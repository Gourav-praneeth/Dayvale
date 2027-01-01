import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { backup } from "../src/backup.ts";
import { fresh } from "../src/model.ts";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  timezoneId: "America/Los_Angeles",
  viewport: { width: 1440, height: 900 },
});
const p = await context.newPage(),
  errors = [];
p.setDefaultTimeout(6000);
p.on("pageerror", (e) => errors.push(e));
p.on("dialog", (d) => d.accept());
const btn = (name) => p.getByRole("button", { name, exact: true }).first();
const click = (name) => btn(name).click();
const modal = p.getByRole("dialog");
const close = () => modal.waitFor({ state: "hidden" });
const label = (name) => p.getByLabel(name, { exact: true });
const sunday = "2027-01-03",
  monday = "2027-01-04";
const task = (title, day = "2027-01-01") => ({ ...fresh("Task", day), title });
const entries = [
  {
    ...task("Budget"),
    time: "10:00",
    blockDay: "2027-01-05",
    minutes: 40,
    tags: "Finance",
    priority: 5,
    color: "Pine",
    list: "Home",
  },
  task("Call"),
  task("Laundry"),
  task("Leave"),
  task("Idea", ""),
  { ...task("Archive", sunday), done: true },
  {
    ...fresh("Event", sunday),
    title: "Brunch",
    time: "10:30",
    end: "11:00",
    repeat: "Daily",
  },
  { ...fresh("Event", sunday), title: "Market" },
  ...["Alarm one", "Alarm two"].map((title) => ({
    ...fresh("Event", monday),
    title,
    time: "00:10",
    reminder: 30,
  })),
  { ...fresh("Goal", sunday), title: "Fitness" },
  { ...fresh("Habit", sunday), title: "Water", logs: { [sunday]: 1 } },
];
const data = backup(
  entries.map((data) => ({ data })),
  { title: "Taylor", zone: "UTC", week: 1 },
);
async function exportData() {
  await click("Settings");
  const download = p.waitForEvent("download");
  await click("Export backup");
  const data = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  await click("Close");
  await close();
  return data.entries;
}
async function selectLate() {
  await click("Tasks");
  await click(/Overdue · 4/);
  for (const name of ["Budget", "Call", "Laundry"])
    await label("Select " + name).check();
  await click("Reschedule");
  await click("Tomorrow");
  await p.getByLabel(/Move 1 separate/).check();
  await p.getByLabel(/Pin these/).check();
  await click("Move tasks");
  await close();
}
try {
  await p.clock.setFixedTime(new Date("2027-01-03T23:45:00Z"));
  await p.goto("http://127.0.0.1:4173");
  await p.getByText("Add your first priority").waitFor();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await click("Settings");
  await p.getByLabel(/Import Planner/).setInputFiles({
    name: "plan.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await p.getByLabel(/Restore preferences/).check();
  await click("Apply import");
  await close();
  await btn(/Alarm one/).waitFor();
  assert.equal(await p.locator(".notice").count(), 2);
  await click("Dismiss");
  await click("Snooze 5 min");
  await p.reload();
  await btn("Weekly review").waitFor();
  assert.equal(await p.locator(".notice").count(), 0);
  await p.clock.setFixedTime(new Date("2027-01-03T23:50:00Z"));
  await p.reload();
  await btn(/Alarm two/).waitFor();
  await click("Dismiss");
  await click("Weekly review");
  await modal.getByText(/Completion date unknown/).waitFor();
  await modal.getByText(/Add next task · Fitness/).waitFor();
  await modal.getByText(/1\/1 days/).waitFor();
  await p.keyboard.press("Escape");
  await close();
  await p.waitForFunction(
    () => document.activeElement?.textContent === "Weekly review",
  );
  await click("Weekly review");
  await modal.getByRole("checkbox", { name: /Laundry/ }).check();
  await click("Plan next week");
  assert.equal(await label("Pick date").inputValue(), monday);
  await click("Move tasks");
  await close();
  await click("Undo");
  await p.getByText("Undone", { exact: true }).waitFor();
  await click("Plan day");
  for (const t of ["Budget", "Call", "Laundry", "Idea"])
    await modal.getByRole("checkbox", { name: new RegExp(t) }).check();
  await click("Pin for this day");
  await modal.getByRole("alert").waitFor();
  await click("Close");
  await close();
  await click("Evening review");
  await modal.getByText("Open commitments", { exact: false }).waitFor();
  await click("Close");
  await close();
  await selectLate();
  await btn(/Overdue · 1/).waitFor();
  await click("Undo");
  await btn(/Overdue · 4/).waitFor();
  await selectLate();
  await btn(/Overdue · 1/).waitFor();
  await p.reload();
  await click("Tasks");
  await click(/Overdue · 1/);
  await btn("Complete Leave").waitFor();
  await click("Inbox");
  await btn("Complete Idea").waitFor();
  await click("Add to inbox");
  await label("Title").fill("Unscheduled task");
  assert.equal(await label("Due date").inputValue(), "");
  await click("Save task");
  await close();
  await btn("Complete Unscheduled task").waitFor();
  await click("Upcoming");
  await btn("Complete Budget").waitFor();
  for (const width of [1440, 820, 390]) {
    await p.setViewportSize({ width, height: 900 });
    await p.screenshot({ path: "/tmp/dayvale-tasks-" + width + ".png" });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await p.setViewportSize({ width: 1200, height: 900 });
  const saved = await exportData();
  assert.equal(saved.filter((t) => t.pin && t.day === monday).length, 3);
  assert.equal(saved.find((t) => t.title === "Budget").blockDay, monday);
  await click("Today");
  await click("Next");
  await btn("Complete Budget").waitFor();
  await click("Calendar");
  await click("Week");
  await p.getByText("Overlaps Brunch").waitFor();
  await p.screenshot({ path: "/tmp/dayvale-week.png" });
  const download = p.waitForEvent("download");
  await click("Export week (.ics)");
  assert.match(
    await readFile(await (await download).path(), "utf8"),
    /SUMMARY:Budget/,
  );
  await p
    .locator("[draggable=true]")
    .filter({ hasText: "Budget" })
    .dragTo(p.locator('[data-day="2027-01-06"]'));
  await btn("Undo").waitFor();
  await click("Undo");
  await p.getByText("Undone", { exact: true }).waitFor();
  await click("Tasks");
  await click("All");
  await click("Duplicate Call");
  await btn("Complete Call (copy)").waitFor();
  await click("Undo");
  await btn("Complete Call (copy)").waitFor({ state: "hidden" });
  for (const t of ["Budget", "Laundry"]) await label("Select " + t).check();
  await click("Complete selected");
  await btn("Reopen Laundry").waitFor();
  const done = await exportData();
  assert.equal(done.filter((t) => t.completedAt).length, 2);
  for (const t of ["Budget", "Laundry"]) await label("Select " + t).check();
  await click("Delete selected");
  await btn("Reopen Laundry").waitFor({ state: "hidden" });
  await click("Undo");
  await btn("Reopen Laundry").waitFor();
  await click("Settings");
  await modal.getByText("Priority labels").click();
  await modal.locator('[name="p3"]').fill("Focus");
  await click("Save settings");
  await close();
  await p.keyboard.press("Control+k");
  await label("Title").fill("Keyboard entry");
  await label("Estimate (min)").fill("55");
  await label("Tags").fill("Personal");
  await modal
    .getByRole("combobox", { name: "Priority", exact: true })
    .selectOption("4");
  await modal
    .getByRole("combobox", { name: "List color", exact: true })
    .selectOption("Pine");
  await label("Title").press("Enter");
  await close();
  await btn("Complete Keyboard entry").waitFor();
  await p.getByText(/Focus · Personal/).waitFor();
  await p.locator("summary").click();
  await p
    .getByRole("combobox", { name: "Tag", exact: true })
    .selectOption("Personal");
  assert.equal(await p.locator(".taskline").count(), 1);
  await click("Calendar");
  await click("Add event");
  await label("Title").fill("Study");
  await label("All day").uncheck();
  await label("Start").fill("10:35");
  await modal
    .getByRole("combobox", { name: "Repeat", exact: true })
    .selectOption("Weekdays");
  await modal.getByText(/Overlaps Brunch/).waitFor();
  await click("Save event");
  await close();
  await btn(/Study/).waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.addStyleTag({ content: "body{font-size:20px}" });
  await p.screenshot({ path: "/tmp/dayvale-phone.png" });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Offline Sunday planning, weekly review, reminders, keyboard, mobile, task batches, drag and calendar export passed",
  );
} catch (e) {
  console.error((await p.locator("body").innerText()).slice(-750));
  throw e;
} finally {
  await browser.close();
}
