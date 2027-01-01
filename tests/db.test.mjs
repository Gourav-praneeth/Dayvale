import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  } finally {
    await pg.close();
  }
});
