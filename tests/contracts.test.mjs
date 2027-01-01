import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { requestFor, responseFor } from "../src/contracts/api.ts";
import {
  deploymentSettings,
  workerKeys,
} from "../src/contracts/environment.ts";
import { planner, Problem } from "../backend/planner.ts";
const id = crypto.randomUUID();
const payload = { kind: "Task", id, title: "Check inbox", day: "2027-01-01" };
const write = {
  payload,
  operation: crypto.randomUUID(),
  personal: true,
  deleting: false,
  base: 0,
};
test("request contracts accept read, private write and both sharing forms", () => {
  for (const [action, body] of [
    ["read", { known: { [id]: 2 } }],
    ["write", write],
    ["share", { key: id }],
    ["share", { key: id, address: "a@example.test", permission: "remove" }],
  ])
    assert.deepEqual(requestFor(action, body), { action, body });
});
test("bad requests become 400 before touching any database", async () => {
  for (const [action, body] of [
    ["read", { known: [] }],
    ["read", { known: { id: -1 } }],
    ["write", { ...write, base: -1 }],
    ["write", { ...write, payload: { ...payload, day: "invalid" } }],
    ["write", { ...write, personal: 1 }],
    ["share", { key: id, permission: "edit" }],
    ["share", { key: id, address: "a@example.test", permission: "owner" }],
    ["other", {}],
  ]) {
    await assert.rejects(
      planner(null, null, id, action, body),
      (e) => e instanceof Problem && e.status === 400,
    );
  }
});
test("response metadata is distinct from cached rows and cannot set local flags", () => {
  const row = {
    id,
    owner: "a@example.test",
    role: "owner",
    shared: false,
    version: 1,
  };
  assert.deepEqual(responseFor("read", [row]), [row]);
  assert.equal(responseFor("write", 2), 2);
  assert.throws(() => responseFor("read", [row, row]));
  assert.throws(() => responseFor("read", [{ ...row, dirty: "x" }]));
  assert.throws(() =>
    responseFor("read", [{ ...row, data: { ...payload, id: "another" } }]),
  );
  assert.throws(() => responseFor("write", 0));
  assert.throws(() => responseFor("share", [{ email: "a", role: "owner" }]));
});
test("template covers deployment keys and contains no configured credentials", () => {
  const env = parseEnv(readFileSync(".env.example", "utf8"));
  assert.deepEqual(
    Object.keys(env).sort(),
    [
      ...workerKeys,
      "VITE_NEON_AUTH_URL",
      "DAYVALE_PAGES_PROJECT",
      "DATABASE_URL_UNPOOLED",
    ].sort(),
  );
  for (const k of [
    ...workerKeys,
    "DATABASE_URL_UNPOOLED",
    "VITE_NEON_AUTH_URL",
  ])
    assert(!env[k], "Expected blank " + k);
});
test("public URL and private binding allowlist stay separate", () => {
  const env = {
    ...Object.fromEntries(workerKeys.map((k) => [k, "example"])),
    AWS_REGION: "us-east-2",
    NEON_AUTH_BASE_URL: "https://sample.neon.tech/auth",
    NEON_AUTH_JWKS_URL: "https://example.test/keys",
    AWS_ENDPOINT_URL_S3: "https://example.test",
    DATABASE_URL_UNPOOLED: "admin",
    VITE_NEON_AUTH_URL: "ignored",
  };
  const cfg = deploymentSettings(env);
  assert.deepEqual(Object.keys(cfg.secrets), [...workerKeys]);
  assert.equal(cfg.publicUrl, env.NEON_AUTH_BASE_URL);
  for (const key of workerKeys)
    assert.throws(() => deploymentSettings({ ...env, [key]: "" }));
  for (const url of [
    "bad",
    "http://sample.neon.tech",
    "https://user@sample.neon.tech",
    "https://example.test",
    "https://sample.neon.tech/?token=mock",
  ])
    assert.throws(() =>
      deploymentSettings({ ...env, NEON_AUTH_BASE_URL: url }),
    );
});
