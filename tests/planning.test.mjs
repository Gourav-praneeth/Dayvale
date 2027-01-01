import test from "node:test";
import assert from "node:assert/strict";
import {
  alerts,
  agenda,
  instant,
  wallClock,
  calendarFile,
  workload,
  overlaps,
  rescheduled,
  occurs,
  overdue,
} from "../src/planning.ts";
import { fresh, nextTask, validate } from "../src/model.ts";
const sunday = "2027-01-03",
  monday = "2027-01-04";
const event = {
  ...fresh("Event", monday),
  time: "00:10",
  title: "Walk, stretch",
  reminder: 30,
};
const task = {
  ...fresh("Task", sunday),
  time: "10:00",
  blockDay: monday,
  title: "Work",
  minutes: 40,
};
test("midnight reminder includes simultaneous alerts, dismissal, and snooze across dates", () => {
  const entries = [event, { ...event, id: "second" }],
    now = new Date("2027-01-04T04:40Z");
  const current = (t, state = {}) =>
    alerts(entries, t, "America/New_York", state);
  assert.equal(current(new Date(+now - 60000)).length, 0);
  const [a, b] = current(now);
  assert.equal(a.d, monday);
  const state = { [a.key]: 0, [b.key]: +now + 300000 };
  assert.equal(current(now, state).length, 0);
  assert.equal(current(new Date(+now + 300000), state).length, 1);
  assert.equal(current(new Date(+now + 360000), state).length, 0);
});
test("planner zone handles DST gap and repeated hour", () => {
  const zone = "America/New_York";
  assert.equal(
    wallClock(new Date(instant("2027-03-14", "02:30", zone)), zone).time,
    "03:30",
  );
  assert.equal(
    new Date(instant("2027-11-07", "01:30", zone)).toISOString(),
    "2027-11-07T05:30:00.000Z",
  );
});
test("recurring event dates, repeat bounds, weekday and biweekly task cadence", () => {
  assert(
    occurs({ ...event, day: "2027-01-31", repeat: "Monthly" }, "2027-02-28"),
  );
  assert(
    !occurs({ ...event, repeat: "Weekly", until: "2027-01-10" }, "2027-01-11"),
  );
  assert.equal(
    nextTask({ ...task, day: "2027-01-01", repeat: "Weekdays" }).day,
    monday,
  );
  assert.equal(
    nextTask({ ...task, repeat: "Every two weeks" }).day,
    "2027-01-17",
  );
  assert.equal(
    nextTask({ ...task, repeat: "Weekly", until: monday }),
    undefined,
  );
});
test("separate block, deadlines, overlaps and workload agree", () => {
  assert(overdue(task, monday));
  assert(!overdue({ ...task, done: true }, monday));
  assert.equal(rescheduled(task, "2027-01-05", false).blockDay, monday);
  assert.equal(rescheduled(task, "2027-01-05", true).blockDay, "2027-01-05");
  const meeting = { ...event, time: "10:30", end: "11:00" };
  assert.equal(overlaps(task, [meeting]).length, 1);
  assert.equal(overlaps(task, [{ ...meeting, time: "10:40" }]).length, 0);
  assert.equal(workload([meeting, task], monday), 70);
  assert.equal(agenda([meeting, task], sunday).length, 0);
});
test("calendar export uses UTC, all-day exclusive end, escaped titles and folded lines", () => {
  const file = calendarFile(
    [event, { ...fresh("Event", sunday), title: "夏".repeat(55) }],
    [sunday, monday],
    "America/New_York",
  );
  assert(file.includes("DTSTART:20270104T051000Z"));
  assert(file.includes("DTEND;VALUE=DATE:20270104"));
  assert(file.includes("SUMMARY:Walk\\, stretch"));
  assert(file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
});
test("new task fields validate on import and recurring copies reset completion", () => {
  const completed = {
    ...task,
    done: true,
    completedAt: new Date().toISOString(),
    color: "Pine",
    priority: 5,
    tags: "Outside",
    repeat: "Daily",
  };
  validate(completed);
  assert.equal(nextTask(completed).completedAt, undefined);
  for (const patch of [
    { minutes: -1 },
    { priority: 6 },
    { until: "2026-12-30" },
    { completedAt: "bad" },
    { color: "invalid" },
  ])
    assert.throws(() => validate({ ...completed, ...patch }));
});
