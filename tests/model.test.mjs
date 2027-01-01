import test from "node:test";
import assert from "node:assert/strict";
import { legacy, habit, nextTask, percent } from "../src/model.ts";
test("legacy export preserves date, mood, goal, habit and tasks", () => {
  const data = legacy({
    goals: [{ text: "Read", value: 33 }],
    habits: [{ id: "a", text: "Walk" }],
    days: {
      "2027-1-2": {
        checks: { a: true },
        mood: 0,
        journal: "Hello",
        plans: [{ text: "Visit" }],
        tasks: [{ text: "Laundry", done: true }],
      },
    },
  });
  assert.equal(data.length, 5);
  assert.equal(data.find((e) => e.kind === "Habit").logs["2027-01-02"], 1);
  assert.equal(data.find((e) => e.kind === "Journal").mood, 0);
  assert.equal(data.find((e) => e.kind === "Task").done, true);
  assert.equal(percent(data.find((e) => e.kind === "Goal")), 33);
});
test("weekly targets and flexible days", () => {
  const e = {
    logs: { "2027-01-04": 1, "2027-01-07": 1, "2027-01-09": 1 },
    target: 3,
    period: "Weekly",
  };
  assert.equal(habit(e, "2027-01-09").streak, 1);
  assert.equal(habit({ ...e, days: [1, 4] }, "2027-01-09").value, 2);
  assert.equal(
    habit({ ...e, period: "Daily", target: 1, grace: 1 }, "2027-01-09").streak,
    2,
  );
});
test("recurrence and milestones", () => {
  assert.equal(
    nextTask({ day: "2028-01-31", repeat: "Monthly" }).day,
    "2028-02-29",
  );
  assert.equal(percent({ steps: [{ done: true }, { done: false }] }), 50);
});
import { mergeChanges, validate } from "../src/model.ts";
test("independent edits merge, conflicting journal edits do not", () => {
  const e = { title: "Day 1", note: "Morning" };
  assert.deepEqual(
    mergeChanges(e, { ...e, title: "Monday" }, { ...e, note: "Evening" }),
    { title: "Monday", note: "Evening" },
  );
  assert.equal(
    mergeChanges(e, { ...e, note: "First" }, { ...e, note: "Second" }),
    undefined,
  );
});
test("invalid dates and malformed checklists are rejected", () => {
  const e = { title: "Test", kind: "Task", day: "2027-02-28", id: "abc" };
  assert.equal(validate(e), e);
  assert.throws(() => validate({ ...e, day: "2027-02-29" }));
  assert.throws(() => validate({ ...e, steps: [{}] }));
});
test("simultaneous completion keeps the accepted timestamp and independent edits", () => {
  const base = { kind: "Task", day: "2027-01-01", title: "Daily", done: false };
  const local = {
    ...base,
    done: true,
    completedAt: "2027-01-01T11:00:00Z",
    note: "Here",
  };
  const remote = { ...base, done: true, completedAt: "2027-01-01T10:00:00Z" };
  assert.deepEqual(mergeChanges(base, local, remote), {
    ...remote,
    note: "Here",
  });
  assert.equal(
    mergeChanges(
      base,
      { ...local, steps: [{ text: "A", done: true }] },
      { ...remote, steps: [{ text: "B", done: false }] },
    ),
    undefined,
  );
});
