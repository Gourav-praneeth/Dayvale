import {
  responseFor,
  type Action,
  type Requests,
  type Responses,
} from "./contracts/api";
import { checkSchedule, personal, retention, same } from "./backup";
import { mergeChanges, validate } from "./model";
import Dexie, { type Table } from "dexie";
import { createAuthClient } from "@neon/auth";
import type { Entry, Row } from "./model";
const url = import.meta.env.VITE_NEON_AUTH_URL;
export const cloud = url ? createAuthClient(url) : null;
export const cacheKey = "dayvale-active-" + url;
export async function rpc<K extends Action>(
  account: string,
  name: K,
  args: Requests[K],
): Promise<Responses[K]> {
  if (!cloud || !navigator.onLine)
    throw Error("Connect to the internet to continue.");
  const { data, error } = await cloud.token();
  if (error || !data?.token) throw Error("Sign in again to sync.");
  const response = await fetch("/api/" + name, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + data.token,
      "X-Dayvale-Account": account,
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Planner API unavailable. Start the Pages Worker.");
  const result = await response.json();
  if (!response.ok) throw Error(result.message || "Sync failed");
  return responseFor(name, result);
}
export class Planner extends Dexie {
  rows!: Table<Row, string>;
  account: string;
  syncing?: Promise<void>;
  status = "Opening…";
  notify = () => {};
  constructor(account: string) {
    super("dayvale-" + account);
    this.account = account;
    this.version(1).stores({ rows: "id,dirty" });
  }
  report(s: string) {
    this.status = s;
    this.notify();
  }
  async cleanup(now = Date.now()) {
    if (cloud) return;
    await this.rows
      .filter(
        (r) =>
          !!r.removed &&
          (r.deletedAt === undefined ||
            (r.deletedAt > 0 && now - r.deletedAt >= retention)),
      )
      .modify((r) => {
        // Older versions kept deleted rows without a timestamp.
        r.deletedAt ??= now;
        if (now - r.deletedAt >= retention) {
          r.data = { id: r.id, kind: r.data.kind, title: "", day: "" };
          delete r.baseData;
          r.deletedAt = 0;
        }
      });
  }
  async applyImport(snapshot: Row[], entries: Entry[]) {
    await this.transaction("rw", this.rows, async () => {
      if (!same(snapshot, await this.rows.toArray()))
        throw Error("Planner changed. Reopen the backup for a fresh preview.");
      const previous = new Map(snapshot.map((r) => [r.id, r]));
      await this.rows.bulkPut(
        entries.map((e) => {
          const old = previous.get(e.id);
          if (cloud && old && e.kind !== "Profile")
            throw Error("Cloud entry already exists.");
          return {
            id: e.id,
            data: validate(e),
            version: old?.version || 0,
            ...(cloud
              ? {
                  dirty: crypto.randomUUID(),
                  baseData: old?.baseData || old?.data,
                }
              : {}),
          };
        }),
      );
    });
    if (cloud) void this.refresh();
  }
  async localChange(before: Row[], after: Row[]) {
    if (cloud) throw Error("Local recovery only.");
    await this.transaction("rw", this.rows, async () => {
      const rows = await this.rows.toArray();
      const active = new Map(rows.map((r) => [r.id, r]));
      const affected = new Set([...before, ...after].map((r) => r.id));
      const expected = new Map(before.map((r) => [r.id, r]));
      for (const id of affected) {
        if (!same(active.get(id), expected.get(id)))
          throw Error("This item has changed. Reopen it before trying again.");
        active.delete(id);
      }
      for (const row of after) {
        validate(row.data);
        active.set(row.id, row);
      }
      checkSchedule([...active.values()].filter(personal).map((r) => r.data));
      await this.rows.bulkDelete(before.map((r) => r.id));
      await this.rows.bulkPut(after);
    });
  }
  async save(e: Entry, removed = false, force = false) {
    validate(e);
    const r = await this.rows.get(e.id);
    if (r?.conflict && !force)
      throw Error("Resolve this conflict in Settings first.");
    if (r?.shared) {
      if (r.role === "view") throw Error("View only");
      await rpc(this.account, "write", {
        payload: e,
        base: r.version,
        operation: crypto.randomUUID(),
        deleting: removed,
        personal: false,
      });
      await this.syncing;
      await this.refresh();
      return;
    }
    await this.rows.put({
      id: e.id,
      data: e,
      baseData: r?.baseData || r?.data,
      version: r?.version || 0,
      removed,
      dirty: cloud ? crypto.randomUUID() : undefined,
    });
    if (cloud) {
      await this.syncing;
      void this.refresh();
    }
  }
  async refresh() {
    if (!cloud) return this.report("On this device");
    if (this.syncing) return this.syncing;
    this.syncing = this.pull()
      .catch((e) => this.report(e.message))
      .finally(() => {
        this.syncing = undefined;
      });
    return this.syncing;
  }
  async pull() {
    if (!navigator.onLine) return this.report("Offline");
    this.report("Syncing");
    const stale = new Set<string>();
    for (const row of await this.rows.where("dirty").above("").toArray()) {
      if (row.conflict || !row.dirty) continue;
      try {
        const version = await rpc(this.account, "write", {
          payload: row.data,
          base: row.version,
          operation: row.dirty,
          deleting: !!row.removed,
          personal: true,
        });
        await this.rows
          .where("id")
          .equals(row.id)
          .modify((r) => {
            r.version = version;
            if (r.dirty === row.dirty) {
              delete r.dirty;
              delete r.baseData;
            } else r.baseData = row.data;
          });
      } catch (e) {
        if (String(e).includes("Version conflict")) stale.add(row.id);
        else throw e;
      }
    }
    const cache = await this.rows.toArray();
    const known = Object.fromEntries(
      cache.filter((r) => !r.dirty && !r.removed).map((r) => [r.id, r.version]),
    );
    const result = await rpc(this.account, "read", { known });
    const cached = new Map(cache.map((r) => [r.id, r.data]));
    const remote: Row[] = result.map((entry) => {
      const data =
        entry.data ??
        (known[entry.id] === entry.version ? cached.get(entry.id) : undefined);
      if (!data || data.id !== entry.id) throw Error("Missing remote data");
      return { ...entry, data: validate(data) };
    });
    let retry = false;
    const now = new Date().toLocaleString();
    const map = new Map(remote.map((r) => [r.id, r]));
    await this.transaction("rw", this.rows, async () => {
      for (const r of await this.rows.toArray()) {
        const incoming = map.get(r.id);
        if (r.dirty) {
          map.delete(r.id);
          if (
            stale.has(r.id) &&
            r.baseData &&
            incoming &&
            !incoming.shared &&
            !r.removed
          ) {
            const data = mergeChanges(r.baseData, r.data, incoming.data);
            if (data) {
              await this.rows.put({
                ...r,
                data,
                version: incoming.version,
                baseData: incoming.data,
                dirty: crypto.randomUUID(),
              });
              retry = true;
              continue;
            }
          }
          if (stale.has(r.id) || r.conflict)
            await this.rows.put({
              ...r,
              conflict: true,
              remote: incoming?.data,
              version: incoming?.version || r.version,
              shared: incoming?.shared,
            });
        } else if (!incoming) await this.rows.delete(r.id);
      }
      await this.rows.bulkPut(
        [...map.values()].map((r) => ({ ...r, updated: now })),
      );
    });
    if (retry) setTimeout(() => void this.refresh(), 100);
    localStorage.setItem(cacheKey, this.account);
    this.report(
      (await this.rows.filter((r) => !!r.conflict).count())
        ? "Review needed"
        : "Synced",
    );
  }
}
