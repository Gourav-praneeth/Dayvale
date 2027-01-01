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
const uid = crypto.randomUUID(),
  items = new Map(),
  ops = new Map();
try {
  async function device() {
    const context = await browser.newContext();
    const page = await context.newPage();
    let signedIn = true;
    page.setDefaultTimeout(9000);
    page.on("pageerror", console.error);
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
      if (url.includes("/sign-out")) {
        signedIn = false;
        return route.fulfill({ headers, json: { success: true } });
      }
      if (!signedIn)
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
              userId: uid,
              expiresAt: new Date(Date.now() + 3600000).toISOString(),
            },
            user: {
              id: uid,
              email: "person@example.test",
              emailVerified: true,
            },
          };
      return route.fulfill({ headers, json });
    });
    await page.route("http://127.0.0.1:4184/api/**", async (route) => {
      const req = route.request();
      assert.equal(req.headers().authorization, "Bearer test-only");
      assert.equal(req.headers()["x-dayvale-account"], uid);
      const headers = {};
      if (req.url().endsWith("/api/read"))
        return route.fulfill({
          headers,
          json: [...items.values()].map((r) =>
            req.postDataJSON().known[r.id] === r.version
              ? { ...r, data: undefined }
              : r,
          ),
        });
      if (req.url().endsWith("/api/write")) {
        const { payload, operation, base } = req.postDataJSON();
        if (!ops.has(operation)) {
          if (base !== (items.get(payload.id)?.version || 0))
            return route.fulfill({
              headers,
              status: 409,
              json: { message: "Version conflict" },
            });
          items.set(payload.id, {
            id: payload.id,
            data: payload,
            version: base + 1,
            role: "owner",
            shared: false,
            owner: "person@example.test",
          });
          ops.set(operation, base + 1);
        }
        return route.fulfill({ headers, json: ops.get(operation) });
      }
      return route.fulfill({ headers, json: { id: uid } });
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
  assert.equal(items.size, 1);
  await a.context().setOffline(false);
  await a.getByRole("dialog").waitFor({ state: "hidden" });
  await a.getByText("Synced", { exact: true }).waitFor();
  await b.evaluate(() => window.dispatchEvent(new Event("focus")));
  await b.getByText("Offline walk").waitFor();
  assert.equal(items.size, 2);
  await b.reload();
  await b.getByText("Offline walk").waitFor();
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
}
