import test from "node:test";
import assert from "node:assert/strict";
import {
  backup,
  parseBackup,
  prepare,
  preview,
  stableId,
  checkSchedule,
} from "../src/backup.ts";
import { fresh, validate, defaults } from "../src/model.ts";
const task = { ...fresh("Task"), title: "Swim" };
const row = (data) => ({ id: data.id, data, version: 0 });
const file = (entries) => JSON.stringify({ dayvale: 1, entries });
test("v2 exports personal data, excludes account and deletion metadata and maps profile", async () => {
  const data = backup(
    [
      row(task),
      { ...row({ ...fresh("Task"), title: "Removed" }), removed: true },
      { ...row({ ...fresh("Goal"), title: "Shared" }), role: "view" },
    ],
    { title: "A", id: "secret", week: 0, quiet: true },
  );
  assert.deepEqual(data.entries, [task]);
  assert(!JSON.stringify(data).includes("secret"));
  const archive = await parseBackup(JSON.stringify(data), "another");
  assert.equal(archive.profile.id, "another");
  assert.equal(archive.profile.week, 0);
  await assert.rejects(
    parseBackup(JSON.stringify({ ...data, entries: [] }), "local"),
  );
});
test("malformed backup, IDs and values fail before planning", async () => {
  for (const raw of [
    "{",
    "null",
    file({}),
    file([task, task]),
    file([{ ...task, id: "bad" }]),
    file([task, { ...fresh("Habit"), title: "Walk", target: -1 }]),
    '{"dayvale":3,"entries":[]}',
  ])
    await assert.rejects(parseBackup(raw, "local"));
  for (const bad of [
    { repeat: "sometimes" },
    { time: "12:00", end: "11:55" },
    { done: 1 },
    { role: "owner" },
    { kind: "Journal", mood: 5 },
    { kind: "Goal", progress: 101 },
    { kind: "Profile", layout: [defaults[0]] },
    { kind: "Habit", logs: [] },
  ])
    assert.throws(() => validate({ ...task, ...bad }));
});
test("v1 detects changed, identical and deleted records and remaps copied chains", async () => {
  const child = { ...task, id: crypto.randomUUID(), source: task.id };
  const archive = await prepare(
    await parseBackup(file([task, child]), "local"),
    "local",
  );
  const rows = [
    row({ ...task, title: "Changed" }),
    { ...row(child), removed: true },
  ];
  assert.deepEqual(
    preview(archive, rows, "skip", false).decisions.map((d) => d.reason),
    ["Changed", "Deleted"],
  );
  assert.deepEqual(preview(archive, rows, "replace", false).writes, [
    task,
    child,
  ]);
  const copies = preview(archive, rows, "copy", false).writes;
  assert.equal(copies[1].source, copies[0].id);
  assert.notEqual(copies[0].id, task.id);
  assert.equal(
    preview(archive, [...rows, ...copies.map(row)], "copy", false).writes
      .length,
    0,
  );
  assert.equal(
    preview(archive, [row(task), row(child)], "skip", false).writes.length,
    0,
  );
});
test("legacy files get repeatable IDs and invalid dates are rejected", async () => {
  const raw = JSON.stringify({
    habits: [],
    goals: [],
    days: { "2027-1-2": { tasks: [{ text: "Laundry" }] } },
  });
  assert.deepEqual(
    await parseBackup(raw, "local"),
    await parseBackup(raw, "local"),
  );
  await assert.rejects(parseBackup(raw.replace("1-2", "2-29"), "local"));
});
test("one reflection, three priorities and one stable successor", async () => {
  const journal = { ...task, kind: "Journal" };
  assert.throws(() => checkSchedule([journal, { ...journal, id: "b" }]));
  assert.throws(() =>
    checkSchedule(
      Array.from({ length: 4 }, () => ({
        ...task,
        id: crypto.randomUUID(),
        pin: true,
      })),
    ),
  );
  assert.throws(() =>
    checkSchedule([
      { ...task, source: "a" },
      { ...task, source: "a" },
    ]),
  );
  assert.equal(
    await stableId("repeat", task.id),
    await stableId("repeat", task.id),
  );
});
test("copying one changed occurrence preserves the entire linked series across retries", async () => {
  const child = { ...task, id: crypto.randomUUID(), source: task.id };
  const archive = await prepare(
    await parseBackup(file([child, task]), "local"),
    "local",
  );
  const rows = [row(task), row({ ...child, title: "Changed" })];
  const { writes, error } = preview(archive, rows, "copy", false);
  assert.equal(error, "");
  assert.equal(writes.length, 2);
  assert.equal(writes[0].source, writes[1].id);
  assert.equal(
    preview(archive, [...rows, ...writes.map(row)], "copy", false).writes
      .length,
    0,
  );
  await assert.rejects(
    parseBackup(file([child, { ...task, source: child.id }]), "local"),
  );
});
test("workspace exports restore in place and isolate linked imports across accounts", async () => {
  const goal = { ...fresh("Goal"), title: "Fitness" };
  const parent = { ...task, goalId: goal.id };
  const child = { ...parent, id: crypto.randomUUID(), source: parent.id };
  const raw = JSON.stringify({
    ...backup([parent, child, goal].map(row), { id: "a", title: "A" }),
    workspace: await stableId("workspace", "a"),
  });
  const load = async (account) =>
    prepare(await parseBackup(raw, account), account);
  const a = await load("a"),
    b = await load("b"),
    c = await load("c");
  assert.deepEqual(a.entries, [parent, child, goal]);
  assert.notEqual(b.entries[0].id, parent.id);
  assert.notEqual(b.entries[0].id, c.entries[0].id);
  assert.equal(b.entries[1].source, b.entries[0].id);
  assert.equal(b.entries[1].goalId, b.entries[2].id);
  assert.equal(
    preview(await load("b"), b.entries.map(row), "skip", false).writes.length,
    0,
  );
  assert.notEqual(
    (await prepare(await parseBackup(file([task]), "b"), "b")).entries[0].id,
    task.id,
  );
});
