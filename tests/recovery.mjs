import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { defaults, fresh } from "../src/model.ts";
import { backup } from "../src/backup.ts";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
const url = "http://127.0.0.1:4173";
async function device() {
  const page = await (await browser.newContext()).newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(url);
  await page.getByText("Add your first priority").waitFor();
  return page;
}
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const upload = (p, data) =>
  p.getByLabel("Import Planner or Dayvale JSON").setInputFiles({
    name: "sample.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
async function download(p) {
  const ready = p.waitForEvent("download");
  await click(p, "Export backup");
  return JSON.parse(await readFile(await (await ready).path(), "utf8"));
}
async function erase(p) {
  await click(p, "Delete");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
}
try {
  const a = await device();
  const image = await a.evaluate(() =>
    document.createElement("canvas").toDataURL("image/jpeg"),
  );
  const day = "2027-01-01";
  const entries = [
    {
      ...fresh("Task", day),
      title: "Yoga",
      repeat: "Daily",
      steps: [{ text: "Stretch", done: true }],
    },
    { ...fresh("Goal", day), title: "Marathon", image, progress: 45 },
    { ...fresh("Habit", day), title: "Read", logs: { [day]: 2 }, target: 3 },
    { ...fresh("Event", day), title: "Run", time: "10:00", end: "11:00" },
    {
      ...fresh("Journal", day),
      title: "Morning",
      note: "Private reflection",
      mood: 4,
    },
  ];
  const data = backup(
    entries.map((data) => ({ id: data.id, data })),
    {
      title: "Taylor",
      zone: "UTC",
      quiet: true,
      week: 0,
      layout: defaults.map((v, i) => ({ ...v, hidden: i === 0 })),
    },
  );
  await click(a, "Settings");
  await upload(a, data);
  await a.getByLabel(/Restore preferences/).check();
  await click(a, "Apply import");
  await a.getByText("Taylor", { exact: true }).last().waitFor();
  await click(a, "Settings");
  const file = await download(a);
  await a.getByText(/Last export/).waitFor();
  assert.deepEqual(file.preferences, data.preferences);
  assert.deepEqual(file.counts, data.counts);
  for (const e of entries)
    assert.deepEqual(
      file.entries.find((v) => v.id === e.id),
      e,
    );
  // A different tab changing the planner must invalidate the open preview.
  await upload(a, {
    dayvale: 1,
    entries: [{ ...fresh("Task"), title: "Stale preview" }],
  });
  await a.getByText("1 to save · 0 to skip").waitFor();
  const other = await a.context().newPage();
  await other.goto(url);
  await other.getByText("Taylor", { exact: true }).last().waitFor();
  await click(other, "Quick add");
  await other.getByLabel("Title", { exact: true }).fill("Concurrent change");
  await click(other, "Save task");
  await other.getByRole("dialog").waitFor({ state: "hidden" });
  await click(a, "Apply import");
  await a.getByText(/Planner changed/).waitFor();
  await click(a, "Cancel");
  const latest = await download(a);
  assert(latest.entries.some((e) => e.title === "Concurrent change"));
  assert(!latest.entries.some((e) => e.title === "Stale preview"));
  await other.close();
  const b = await device();
  await b.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await b.context().setOffline(true);
  await click(b, "Settings");
  await upload(b, file);
  await b.getByLabel(/Restore preferences/).check();
  await click(b, "Apply import");
  await b.getByRole("dialog").waitFor({ state: "hidden" });
  await b.reload();
  await b.getByText("Taylor", { exact: true }).last().waitFor();
  await click(b, "Settings");
  const restored = await download(b);
  assert.deepEqual(restored.entries, file.entries);
  assert.deepEqual(restored.preferences, file.preferences);
  await upload(b, file);
  await b.getByText("0 to save · 5 to skip").waitFor();
  await click(b, "Cancel");
  await upload(b, {
    dayvale: 1,
    entries: [
      { ...fresh("Task"), title: "Must roll back" },
      { ...entries[3], end: "08:00" },
    ],
  });
  await b
    .getByText(/Invalid entry/)
    .first()
    .waitFor();
  assert.deepEqual((await download(b)).entries, file.entries);
  await click(b, "Close");
  await click(b, "Tasks");
  await click(b, "Complete Yoga");
  await b.getByLabel("Reopen Yoga").waitFor();
  await b.getByLabel("Complete Yoga").waitFor();
  await click(b, "Undo");
  await b.getByLabel("Reopen Yoga").waitFor({ state: "hidden" });
  assert.equal(await b.getByLabel("Complete Yoga").count(), 1);
  await click(b, /^Yoga/);
  await b.getByLabel("Due date").fill("2027-02-10");
  await click(b, "Save task");
  await b.getByRole("dialog").waitFor({ state: "hidden" });
  await click(b, "Undo");
  await click(b, /^Yoga/);
  assert.equal(await b.getByLabel("Due date").inputValue(), day);
  await erase(b);
  await click(b, "Undo");
  await click(b, /^Yoga/);
  await erase(b);
  await b.reload();
  await b.setViewportSize({ width: 390, height: 844 });
  await click(b, "More");
  await click(b, "Settings");
  await click(b, "Trash (1)");
  await click(b, "Restore");
  await b.getByText("Restored · Yoga").waitFor();
  await b.setViewportSize({ width: 1440, height: 900 });
  await click(b, "Settings");
  assert.deepEqual((await download(b)).entries, file.entries);
  await upload(b, {
    dayvale: 1,
    entries: [{ ...entries[0], title: "New yoga" }],
  });
  await b.getByText(/Skip · Changed/).waitFor();
  await b.getByLabel("Existing IDs").selectOption("replace");
  await click(b, "Apply import");
  await b.getByRole("dialog").waitFor({ state: "hidden" });
  await click(b, "Tasks");
  await click(b, /^New yoga/);
  await erase(b);
  await b.clock.setFixedTime(new Date(Date.now() + 31 * 86400000));
  await b.reload();
  await click(b, "Settings");
  await b.getByText("Trash (0)").waitFor();
  // Check the old content is actually purged, not just hidden in the UI.
  await b.waitForFunction(
    (id) =>
      new Promise((resolve) => {
        const request = indexedDB.open("dayvale-local");
        request.onsuccess = () => {
          const db = request.result;
          const read = db.transaction("rows").objectStore("rows").get(id);
          read.onsuccess = () => {
            db.close();
            resolve(
              read.result?.deletedAt === 0 &&
                read.result.data.title === "" &&
                !read.result.baseData,
            );
          };
        };
      }),
    entries[0].id,
  );
  await upload(b, file);
  await b.getByText("Skip · Deleted").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Offline backup, restore, preferences, validation, undo, mobile Trash and expiry passed",
  );
} finally {
  await browser.close();
}
