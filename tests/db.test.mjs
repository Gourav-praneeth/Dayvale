import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stableId, prepare } from "../src/backup.ts";
import { nextTask } from "../src/model.ts";
import { planner } from "../backend/planner.ts";
import { handle } from "../backend/worker.ts";
test("Worker rejects unauthenticated requests before any database operation", async () => {
  for (const path of ["read", "share", "write"]) {
    const res = await handle(
      new Request("https://test.invalid/api/" + path, { method: "POST" }),
      {},
    );
    assert.equal(res.status, 401);
  }
});
test("Neon pilot migration, invite checks, retries, ownership, image lifecycle and revocation", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      'create schema neon_auth;create table neon_auth."user"(id uuid primary key,email text,"emailVerified" boolean);',
    );
    await pg.exec(readFileSync("drizzle/0000_dayvale.sql", "utf8"));
    const db = drizzle(pg);
    const [a, b, c, d, key, op] = Array.from({ length: 6 }, () =>
      crypto.randomUUID(),
    );
    for (const [id, email] of [
      [a, "a@x"],
      [b, "b@x"],
      [c, "c@x"],
      [d, "d@x"],
    ])
      await pg.query('insert into neon_auth."user" values ($1,$2,$3)', [
        id,
        email,
        id !== d,
      ]);
    await pg.exec("insert into dayvale.members values ('a@x'),('b@x'),('d@x')");
    const bucket = new Map();
    const storage = {
      put: async (k, v) => bucket.set(k, v),
      get: async (k) => bucket.get(k),
      remove: async (k) => bucket.delete(k),
    };
    const run = (actor, name, input = {}) =>
      planner(db, storage, actor, name, input);
    const payload = {
      id: key,
      kind: "Goal",
      title: "Walk",
      day: "2027-01-02",
      image: "data:image/jpeg;base64,/9j/",
    };
    const write = (actor, base, extra = {}) =>
      run(actor, "write", {
        payload,
        operation: crypto.randomUUID(),
        base,
        personal: false,
        deleting: false,
        ...extra,
      });
    const share = (actor, permission) =>
      run(actor, "share", { key, address: "b@x", permission });
    await assert.rejects(run(c, "read"), /denied/);
    await assert.rejects(run(d, "read"), /denied/);
    const put = storage.put;
    storage.put = async () => {
      throw Error("upload failed");
    };
    await assert.rejects(write(a, 0, { operation: op }), /upload failed/);
    assert.deepEqual(await run(a, "read"), []);
    assert.equal(
      (await pg.query("select * from dayvale.receipts")).rows.length,
      0,
    );
    storage.put = put;
    assert.equal(await write(a, 0, { operation: op }), 1);
    assert.equal(await write(a, 0, { operation: op }), 1);
    assert.equal(bucket.size, 1);
    assert.equal(
      (await pg.query("select data from dayvale.items")).rows[0].data.image,
      undefined,
    );
    assert.deepEqual(await run(b, "read"), []);
    assert.equal((await share(a, "view"))[0].role, "view");
    assert.equal((await run(b, "read"))[0].data.image, payload.image);
    assert.equal(
      (await run(b, "read", { known: { [key]: 1 } }))[0].data,
      undefined,
    );
    await assert.rejects(write(b, 1), /denied/);
    await assert.rejects(share(b, "edit"), /denied/);
    await share(a, "edit");
    await assert.rejects(write(a, 1, { personal: true }), /conflict/);
    await assert.rejects(write(b, 1, { deleting: true }), /denied/);
    assert.equal(await write(b, 1), 2);
    assert.equal(bucket.size, 1);
    await assert.rejects(write(b, 1), /conflict/);
    await share(a, "remove");
    assert.deepEqual(await run(b, "read"), []);
    await assert.rejects(write(b, 2), /denied/);
    await write(a, 2, { deleting: true });
    assert.equal(bucket.size, 0);
    assert.deepEqual(await run(a, "read"), []);
    const task = {
      kind: "Task",
      title: "Repeat",
      id: crypto.randomUUID(),
      day: "2027-01-01",
      repeat: "Daily",
    };
    const save = (entry, base = 0, extra = {}) =>
      write(a, base, { payload: entry, personal: true, ...extra });
    await save(task);
    const successor = {
      ...nextTask(task),
      id: await stableId("repeat", task.id),
    };
    const parent = { ...task, done: true };
    const operation = crypto.randomUUID();
    await assert.rejects(
      save(parent, 1, { successor: { ...successor, id: crypto.randomUUID() } }),
      /Invalid/,
    );
    assert.equal((await run(a, "read"))[0].data.done, undefined);
    assert.equal(await save(parent, 1, { successor, operation }), 2);
    assert.equal(await save(parent, 1, { successor, operation }), 2);
    await assert.rejects(save(parent, 1, { successor }), /conflict/);
    await assert.rejects(
      save({ ...successor, id: crypto.randomUUID() }),
      /repeat already/,
    );
    assert.equal((await run(a, "read")).length, 2);
    const journal = {
      kind: "Journal",
      day: task.day,
      id: crypto.randomUUID(),
      title: "Reflection",
      note: "One",
    };
    await save(journal);
    await assert.rejects(
      save({ ...journal, id: crypto.randomUUID(), note: "Two" }),
      /reflection already/,
    );
    const pin = () => ({ ...task, id: crypto.randomUUID(), pin: true });
    for (let i = 0; i < 3; i++) await save(pin());
    await assert.rejects(save(pin()), /Three priorities/);
    const entry = { ...task, id: crypto.randomUUID() };
    await save(entry);
    await run(a, "share", {
      key: entry.id,
      address: "b@x",
      permission: "edit",
    });
    await assert.rejects(
      write(b, 1, { payload: { ...entry, pin: true } }),
      /Three priorities/,
    );
    const archive = { entries: [task, successor], label: "Legacy" };
    for (const actor of [a, b]) {
      const imported = await prepare(archive, actor);
      for (const e of imported.entries)
        await write(actor, 0, { payload: e, personal: true });
      await write(actor, 1, {
        payload: { ...imported.entries[0], title: actor },
      });
      const visible = await run(actor, "read");
      assert.equal(
        visible.find((r) => r.id === imported.entries[0].id).data.title,
        actor,
      );
    }
  } finally {
    await pg.close();
  }
});
