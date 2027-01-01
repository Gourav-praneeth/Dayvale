import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const p = await context.newPage();
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const save = async (k) => {
    await click("Save " + k);
    await p.getByRole("dialog").waitFor({ state: "hidden" });
  };
  if (process.env.TEST_WORKER) {
    const response = await context.request.post(
      "http://127.0.0.1:4173/api/read",
      { data: {} },
    );
    assert.equal(response.status(), 401);
    assert.equal(response.headers()["cache-control"], "no-store");
  }
  await p.goto("http://127.0.0.1:4173");
  await p.getByText("Add your first priority").waitFor();
  await p.screenshot({ path: "/tmp/blank.png" });
  await click("Settings");
  await click("Load example week");
  await p.getByText("Review portfolio updates").waitFor();
  for (const width of [1440, 820, 390]) {
    await p.setViewportSize({ width, height: 900 });
    await p.screenshot({ path: "/tmp/day" + width + ".png" });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await p.setViewportSize({ width: 1280, height: 860 });
  await click("Quick add");
  await p.getByLabel("Title", { exact: true }).fill("Proof task");
  await save("task");
  await click("Tasks");
  await click("Complete Proof task");
  await p.getByLabel("Reopen Proof task").waitFor();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await p.reload();
  await click("Tasks");
  await p.getByLabel("Reopen Proof task").waitFor();
  for (const kind of ["Habit", "Goal", "Event", "Journal"]) {
    await click("Today");
    await click("Add " + kind);
    if (kind === "Journal") await p.locator("textarea").fill("A long walk");
    else await p.getByLabel("Title", { exact: true }).fill("Offline " + kind);
    await save(kind.toLowerCase());
  }
  await p.reload();
  await p.getByText("Offline Event").waitFor();
  await click("Edit layout");
  await click("Hide");
  await click("Save layout");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await p.reload();
  await p.getByText("Offline Event").waitFor();
  assert.equal(await p.getByText("Priorities", { exact: true }).count(), 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await click("More");
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Journal", exact: true })
    .click();
  await click("Read reflection");
  await p.locator("textarea").fill("Recovered journal text");
  await p.reload();
  await click("Read reflection");
  assert.equal(
    await p.locator("textarea").inputValue(),
    "Recovered journal text",
  );
  await save("journal");
  await click("More");
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  await p.getByLabel("Display name").fill("Test planner");
  await click("Save settings");
  await p.getByText("Test planner", { exact: true }).last().waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
