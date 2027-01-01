// Two isolated browser profiles and simulated Neon Auth and Worker endpoints. No network credentials.
import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.VITE_NEON_AUTH_URL = "https://dayvaletest.neon.tech/neondb/auth";
const vite = await createServer({
  envDir: false,
  server: { host: "127.0.0.1", port: 4184, strictPort: true },
});
await vite.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true });
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import { planner, Problem } from "../backend/planner.ts";
import { stableId } from "../src/backup.ts";
import { nextTask } from "../src/model.ts";
const uid = crypto.randomUUID(),
  other = crypto.randomUUID();
const pg = new PGlite();
const db = drizzle(pg);
const bucket = new Map();
const files = {
  put: async (k, v) => bucket.set(k, v),
  get: async (k) => bucket.get(k),
  remove: async (k) => bucket.delete(k),
};
const call = (actor, action, input = {}) =>
  planner(db, files, actor, action, input);
const read = () => call(uid, "read");
const errors = [];
try {
  await pg.exec(
    'create schema neon_auth;create table neon_auth."user"(id uuid primary key,email text,"emailVerified" boolean);',
  );
  await pg.exec(readFileSync("drizzle/0000_dayvale.sql", "utf8"));
  for (const [id, email] of [
    [uid, "person@example.test"],
    [other, "second@example.test"],
  ]) {
    await pg.query('insert into neon_auth."user" values ($1,$2,true)', [
      id,
      email,
    ]);
    await pg.query("insert into dayvale.members values ($1)", [email]);
  }
  async function device() {
    const context = await browser.newContext();
    const page = await context.newPage();
    const state = { actor: uid, fail: 0, drop: false, requests: [] };
    page.state = state;
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://dayvaletest.neon.tech/**", async (route) => {
      const url = route.request().url();
      const headers = {
        "access-control-allow-origin": "http://127.0.0.1:4184",
        "access-control-allow-credentials": "true",
        "access-control-allow-headers":
          route.request().headers()["access-control-request-headers"] || "*",
        "access-control-allow-methods": "GET,POST,OPTIONS",
      };
      if (route.request().method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      if (url.includes("/sign-in/social"))
        return route.fulfill({
          headers,
          json: {
            redirect: true,
            url: "http://127.0.0.1:4184/?reauthenticated=1",
          },
        });
      if (url.includes("/sign-out")) {
        state.actor = null;
        return route.fulfill({ headers, json: { success: true } });
      }
      if (!state.actor)
        return route.fulfill({
          headers,
          body: "null",
          contentType: "application/json",
        });
      const json = url.includes("/token")
        ? { token: "test-only" }
        : {
            session: {
              id: "abc",
              userId: state.actor,
              expiresAt: new Date(Date.now() + 3600000).toISOString(),
            },
            user: {
              id: state.actor,
              email: "person@example.test",
              emailVerified: true,
            },
          };
      return route.fulfill({ headers, json });
    });
    await page.route("http://127.0.0.1:4184/api/**", async (route) => {
      const req = route.request();
      const action = req.url().split("/").pop(),
        body = req.postDataJSON();
      assert.equal(req.headers().authorization, "Bearer test-only");
      if (!state.actor || req.headers()["x-dayvale-account"] !== state.actor)
        return route.fulfill({ status: 401, json: { message: "Expired" } });
      if (action === "write") {
        state.requests.push(body);
        if (state.fail && (!state.target || state.target === body.payload.id))
          return route.fulfill({
            status: state.fail,
            json: { message: "Rejected test change" },
          });
      }
      try {
        const json = await call(state.actor, action, body);
        if (action === "write" && state.drop) return route.abort();
        if (action === "write" && state.hold) await state.hold;
        return route.fulfill({ json });
      } catch (e) {
        if (!(e instanceof Problem)) throw e;
        return route.fulfill({
          status: e.status,
          json: { message: e.message },
        });
      }
    });
    await page.goto("http://127.0.0.1:4184");
    return page;
  }
  const a = await device();
  await a.getByLabel("Display name").fill("Morgan");
  await a.getByText("Save settings").click();
  await a.getByRole("dialog").waitFor({ state: "hidden" });
  await a.getByText("Synced", { exact: true }).waitFor();
  const b = await device();
  await b.getByText("Morgan", { exact: true }).last().waitFor();
  await a.context().setOffline(true);
  await a.getByText("Quick add", { exact: true }).click();
  await a.getByLabel("Title", { exact: true }).fill("Offline walk");
  await a.getByText("Save task").click();
  await a.getByText("Offline walk").waitFor();
  assert.equal((await read()).length, 1);
  await a.context().setOffline(false);
  await a.getByRole("dialog").waitFor({ state: "hidden" });
  await a.getByText("Synced", { exact: true }).waitFor();
  await b.evaluate(() => window.dispatchEvent(new Event("focus")));
  await b.getByText("Offline walk").waitFor();
  assert.equal((await read()).length, 2);
  await b.reload();
  await b.getByText("Offline walk").waitFor();
  const attach = async (page) =>
    page.evaluate(async (id) => {
      const { Planner } = await import("/src/store.ts");
      window.testPlanner = new Planner(id);
    }, uid);
  const sync = (page) =>
    page.evaluate(async () => {
      await window.testPlanner.refresh();
      return window.testPlanner.status;
    });
  const save = (page, data, next, remove = false) =>
    page.evaluate(
      async ({ data, next, remove }) => {
        const p = window.testPlanner;
        await p.save(data, remove, next);
        await p.syncing;
      },
      { data, next, remove },
    );
  const row = (page, id) =>
    page.evaluate((id) => window.testPlanner.rows.get(id), id);
  const settings = (page) => page.getByLabel("Storage and sync").click();
  const close = (page) =>
    page.getByRole("dialog").getByLabel("Close", { exact: true }).click();
  const task = (title, extra = {}) => ({
    id: crypto.randomUUID(),
    kind: "Task",
    day: "2027-01-01",
    title,
    ...extra,
  });
  const remote = async (id) => (await read()).find((r) => r.id === id)?.data;
  await attach(a);
  await attach(b);
  const list = task("Trip", { steps: [{ text: "Passport", done: false }] });
  await save(a, list);
  await sync(b);
  await b.context().setOffline(true);
  await save(b, { ...list, steps: [{ text: "Camera", done: false }] });
  await save(a, { ...list, steps: [{ text: "Tickets", done: false }] });
  await b.context().setOffline(false);
  await sync(b);
  assert((await row(b, list.id)).conflict);
  await b.reload();
  await attach(b);
  await sync(b);
  await settings(b);
  const review = b.locator(".sync-review");
  await review.getByText(/Camera/).waitFor();
  await review.getByText(/Tickets/).waitFor();
  b.state.fail = 503;
  await review.getByText("Use device").click();
  await review
    .getByRole("button", { name: "Retry change", disabled: false })
    .waitFor();
  assert.equal((await row(b, list.id)).remote.steps[0].text, "Tickets");
  b.state.fail = 0;
  await review.getByText("Retry change").click();
  await review.waitFor({ state: "hidden" });
  assert.equal((await remote(list.id)).steps[0].text, "Camera");
  await close(b);
  const invalid = task("Rejected"),
    valid = task("Unrelated");
  a.state.fail = 400;
  a.state.target = invalid.id;
  await save(a, invalid);
  await save(a, valid);
  assert.equal((await remote(valid.id)).title, valid.title);
  assert((await row(a, invalid.id)).blocked);
  await settings(a);
  a.state.fail = 0;
  a.state.target = null;
  await a.getByText("Retry change").click();
  await a.locator(".sync-review").waitFor({ state: "hidden" });
  await close(a);
  const photo = task("Photo", {
    kind: "Goal",
    image: "data:image/jpeg;base64,/9j/",
  });
  a.state.fail = 502;
  a.state.target = photo.id;
  await save(a, photo);
  assert.equal((await row(a, photo.id)).data.image, photo.image);
  const pendingImage = (await row(a, photo.id)).dirty;
  assert(pendingImage);
  a.state.fail = 0;
  a.state.target = null;
  await sync(a);
  assert.equal(a.state.requests.at(-1).operation, pendingImage);
  assert.equal((await remote(photo.id)).image, photo.image);
  const lost = task("Lost acknowledgement");
  a.state.drop = true;
  await save(a, lost);
  const op = (await row(a, lost.id)).dirty;
  assert(op);
  a.state.drop = false;
  await sync(a);
  assert.equal(a.state.requests.at(-1).operation, op);
  assert.equal((await row(a, lost.id)).version, 1);
  let release;
  a.state.hold = new Promise((resolve) => {
    release = resolve;
  });
  const delayed = task("Slow acknowledgement");
  const started = a.waitForRequest((r) => r.url().endsWith("/write"));
  const first = save(a, delayed);
  await started;
  await a.evaluate(async (data) => window.testPlanner.save(data), {
    ...delayed,
    title: "Newer edit",
  });
  release();
  await first;
  await sync(a);
  assert.equal((await remote(delayed.id)).title, "Newer edit");
  const removed = task("Deletion");
  await save(a, removed);
  await sync(b);
  await save(a, removed, undefined, true);
  await save(b, { ...removed, note: "Keep me" });
  assert((await row(b, removed.id)).conflict);
  await settings(b);
  await b.getByText("Keep private copy").click();
  await b.locator(".sync-review").waitFor({ state: "hidden" });
  await close(b);
  await sync(b);
  assert((await read()).some((r) => r.data.note === "Keep me"));
  console.log(
    "Conflict review, rejected writes, lost responses, late acknowledgements and deletion recovery passed",
  );
  for (const [first, second, day] of [
    [a, b, "2027-02-01"],
    [b, a, "2027-02-02"],
  ]) {
    const parent = task("Repeat", { day, repeat: "Daily" });
    await save(first, parent);
    for (let i = 0; i < 2; i++)
      await save(first, task("Pinned " + i, { day, pin: true }));
    await sync(second);
    const successor = {
      ...nextTask(parent),
      id: await stableId("repeat", parent.id),
    };
    const pending = [];
    for (const page of [first, second]) {
      await page.context().setOffline(true);
      const note = page === a ? "Morning" : "Evening";
      await save(
        page,
        {
          ...parent,
          done: true,
          completedAt: day + (page === a ? "T10:00:00Z" : "T11:00:00Z"),
        },
        successor,
      );
      const journal = task("Reflection", { kind: "Journal", day, note }),
        pin = task(note, { day, pin: true });
      pending.push({ journal, pin });
      await save(page, journal);
      await save(page, pin);
    }
    for (const page of [first, second]) {
      await page.context().setOffline(false);
      await sync(page);
    }
    const snapshot = (await read()).map((r) => r.data);
    assert.equal(snapshot.filter((e) => e.source === parent.id).length, 1);
    assert.equal(snapshot.filter((e) => e.pin && e.day === day).length, 3);
    assert.equal(
      snapshot.find((e) => e.kind === "Journal" && e.day === day).note,
      pending[0].journal.note,
    );
    const { journal, pin } = pending[1];
    assert((await row(second, journal.id)).blocked);
    assert((await row(second, pin.id)).blocked);
    assert.equal((await row(second, parent.id)).dirty, undefined);
    assert.equal((await row(second, successor.id)).dirty, undefined);
    await settings(second);
    await second.getByText("Keep without pin").click();
    await close(second);
    await sync(second);
    await save(second, { ...journal, day: day.replace("02-", "03-") });
    assert.equal((await remote(journal.id)).note, journal.note);
    assert.equal((await remote(pin.id)).pin, false);
  }
  console.log(
    "Recurring completion, reflections and pin limits passed in both reconnect orders",
  );
  const shared = task("Shared notes");
  await call(other, "write", {
    payload: shared,
    operation: crypto.randomUUID(),
    base: 0,
    personal: true,
    deleting: false,
  });
  const grant = (permission) =>
    call(other, "share", {
      key: shared.id,
      address: "person@example.test",
      permission,
    });
  await grant("edit");
  await sync(a);
  assert.equal((await row(a, shared.id)).role, "edit");
  await grant("view");
  await sync(a);
  assert.equal((await row(a, shared.id)).role, "view");
  await a.context().setOffline(true);
  await grant("remove");
  assert(await row(a, shared.id));
  await a.context().setOffline(false);
  await sync(a);
  assert.equal(await row(a, shared.id), undefined);
  const expired = task("Private pending");
  a.state.fail = 401;
  await save(a, expired);
  await a.evaluate(() => window.dispatchEvent(new Event("focus")));
  await a.getByLabel("Storage and sync").getByText("Sign in again").waitFor();
  await settings(a);
  a.state.fail = 0;
  await a.getByRole("button", { name: "Sign in again", exact: true }).click();
  await a.waitForURL("**/?reauthenticated=1");
  await attach(a);
  await sync(a);
  assert.equal((await remote(expired.id)).title, expired.title);
  const retained = task("Switch pending");
  a.state.fail = 401;
  await save(a, retained);
  await settings(a);
  a.once("dialog", (d) => d.accept());
  await a.getByText("Clear device and sign out").click();
  await a.getByText(/Save drafts and sync pending/).waitFor();
  a.once("dialog", (d) => d.accept());
  await a.getByText("Switch account").click();
  await a.getByText("Continue with Google").waitFor();
  a.state.actor = other;
  a.state.fail = 0;
  await a.reload();
  await a.getByText("Synced", { exact: true }).waitFor();
  assert.equal(await a.getByText("Morgan", { exact: true }).count(), 0);
  assert.equal(await a.getByText("Offline walk").count(), 0);
  a.state.actor = uid;
  await a.reload();
  await attach(a);
  await sync(a);
  assert.equal((await remote(retained.id)).title, retained.title);
  await settings(a);
  a.once("dialog", (d) => d.accept());
  await a.getByText("Clear device and sign out").click();
  await a.getByText("Continue with Google").waitFor();
  await attach(a);
  assert.equal(await a.evaluate(() => window.testPlanner.rows.count()), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Access downgrade, revocation, session recovery, account isolation and protected clearing passed",
  );
  await b
    .getByRole("button", { name: "Settings", exact: true })
    .first()
    .click();
  b.once("dialog", (d) => d.accept());
  await b.getByText("Sign out", { exact: true }).click();
  await b.getByText("Continue with Google").waitFor();
  assert.equal(await b.getByText("Offline walk").count(), 0);
  console.log("Two-profile offline sync simulation passed");
} finally {
  await browser.close();
  await vite.close();
  await pg.close();
}
