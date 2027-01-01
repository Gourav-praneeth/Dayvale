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
class SyncError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function rpc<K extends Action>(
  account: string,
  name: K,
  args: Requests[K],
): Promise<Responses[K]> {
  if (!cloud || !navigator.onLine)
    throw Error("Connect to the internet to continue.");
  const { data, error } = await cloud.token();
  if (error || !data?.token) throw new SyncError(401, "Sign in again to sync.");
  const response = await fetch("/api/" + name, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + data.token,
      "X-Dayvale-Account": account,
    },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401)
    throw new SyncError(401, "Sign in again to sync.");
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Planner API unavailable. Start the Pages Worker.");
  const result = await response.json();
  if (!response.ok)
    throw new SyncError(response.status, result.message || "Sync failed");
  return responseFor(name, result);
}
export class Planner extends Dexie {
  rows!: Table<Row, string>;
  account: string;
  syncing?: Promise<void>;
  status = "Opening…";
  paused = false;
  again = false;
  get lastSync() {
    return localStorage.getItem("dayvale-refresh-" + this.account);
  }
  async clearCopies() {
    await this.transaction("rw", this.rows, async () => {
      if (
        (await this.rows.where("dirty").above("").count()) ||
        Object.keys(localStorage).some((k) =>
          k.startsWith("draft-" + this.account + "-"),
        )
      )
        throw Error(
          "Save drafts and sync pending changes before clearing this device.",
        );
      await this.rows.clear();
    });
    for (const prefix of [
      "dayvale-refresh-",
      "dayvale-alerts-",
      "dayvale-export-",
    ])
      localStorage.removeItem(prefix + this.account);
  }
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
  async save(e: Entry, removed = false, next?: Entry) {
    validate(e);
    const r = await this.rows.get(e.id);
    if (r?.conflict) throw Error("Resolve this conflict in Settings first.");
    if (r?.shared) {
      if (r.role === "view") throw Error("View only");
      try {
        await rpc(this.account, "write", {
          payload: e,
          base: r.version,
          operation: crypto.randomUUID(),
          deleting: removed,
          personal: false,
        });
      } finally {
        await this.syncing;
        await this.refresh();
      }
      return;
    }
    await this.transaction("rw", this.rows, async () => {
      if (!same(r, await this.rows.get(e.id)))
        throw Error("Item changed. Reopen before saving.");
      if (next)
        await this.rows.add({
          id: next.id,
          data: validate(next),
          version: 0,
          dirty: crypto.randomUUID(),
          waitingFor: e.id,
          baseData: next,
        });
      const successor = r?.successor;
      const detach =
        successor &&
        (removed ||
          !e.done ||
          r?.data.day !== e.day ||
          r?.data.repeat !== e.repeat ||
          r?.data.until !== e.until);
      if (detach) {
        await this.rows.update(successor.id, { waitingFor: undefined });
      }
      await this.rows.put({
        id: e.id,
        data: e,
        baseData: r?.baseData || (r?.version ? r.data : undefined),
        version: r?.version || 0,
        removed,
        dirty: cloud ? crypto.randomUUID() : undefined,
        waitingFor: r?.waitingFor,
        successor: next ?? (detach ? undefined : successor),
      });
    });
    if (cloud) void this.refresh();
  }
  async resolve(
    row: Row,
    action: "cloud" | "device" | "copy" | "retry" | "unpin" | "detach",
  ) {
    await this.syncing;
    if (action === "cloud" || action === "copy") {
      // Stop any automatic retry of the prior choice before refreshing.
      if (row.resolving) {
        await this.transaction("rw", this.rows, async () => {
          if (!same(row, await this.rows.get(row.id)))
            throw Error("Review the latest changes first.");
          await this.rows.update(row.id, { resolving: false });
        });
        row = { ...row, resolving: false };
      }
      await this.refresh();
      if (this.status !== "Synced")
        throw Error(
          "Refresh successfully before resolving. Your edits are safe.",
        );
    }
    await this.transaction("rw", this.rows, async () => {
      const current = await this.rows.get(row.id);
      if (!current || !row.dirty || !same(row, current))
        throw Error("Changes arrived. Review both versions again.");
      if (action === "retry") {
        await this.rows.update(row.id, { blocked: undefined });
      } else if (action === "unpin" || action === "detach") {
        const data = {
          ...row.data,
          ...(action === "unpin" ? { pin: false } : { source: undefined }),
        };
        await this.rows.update(row.id, {
          data: validate(data),
          blocked: undefined,
          dirty: crypto.randomUUID(),
        });
      } else if (action === "device") {
        if (!row.remote || row.shared)
          throw Error("Use a private copy instead.");
        await this.rows.update(row.id, {
          resolving: true,
          blocked: undefined,
          dirty: crypto.randomUUID(),
        });
      } else {
        if (action === "copy") {
          const id = crypto.randomUUID();
          const data = validate({
            ...row.data,
            id,
            source: undefined,
            pin: undefined,
            title: row.data.title + " (copy)",
          });
          await this.rows.add({
            id,
            data,
            version: 0,
            dirty: crypto.randomUUID(),
          });
        }
        if (row.successor)
          await this.rows.update(row.successor.id, { waitingFor: undefined });
        if (row.remote)
          await this.rows.put({
            id: row.id,
            version: row.version,
            data: row.remote,
            role: "owner",
            shared: row.shared,
            owner: row.owner,
          });
        else await this.rows.delete(row.id);
      }
    });
    await this.refresh();
  }
  async refresh() {
    if (!cloud) return this.report("On this device");
    if (this.paused) return;
    if (this.syncing) {
      this.again = true;
      return this.syncing;
    }
    this.syncing = navigator.locks
      .request(this.name, async () => {
        do {
          this.again = false;
          if (this.paused) return;
          await this.pull();
        } while (this.again);
      })
      .catch((e: unknown) =>
        this.report(
          e instanceof SyncError && e.status === 401
            ? "Sign in again"
            : e instanceof SyncError && e.status === 403
              ? "Access denied"
              : "Sync interrupted · Retry",
        ),
      )
      .finally(() => {
        this.syncing = undefined;
      });
    return this.syncing;
  }
  async pull() {
    if (!navigator.onLine) return this.report("Offline");
    this.report("Syncing");
    const stale = new Map<string, string>();
    let interrupted = false;
    for (const row of await this.rows.where("dirty").above("").toArray()) {
      if (
        row.blocked ||
        row.waitingFor ||
        (row.conflict && !row.resolving) ||
        !row.dirty
      )
        continue;
      if (this.paused) return;
      try {
        const version = await rpc(this.account, "write", {
          payload: row.data,
          base: row.version,
          operation: row.dirty,
          deleting: !!row.removed,
          personal: true,
          successor: row.successor,
        });
        await this.transaction("rw", this.rows, async () => {
          const r = await this.rows.get(row.id);
          if (!r || r.version !== row.version) return;
          if (row.successor) {
            const child = await this.rows.get(row.successor.id);
            if (child?.waitingFor === row.id) {
              const edited = child.removed || !same(child.data, row.successor);
              await this.rows.put({
                ...child,
                waitingFor: undefined,
                version: 1,
                dirty: edited ? child.dirty : undefined,
                baseData: edited ? row.successor : undefined,
              });
              if (edited) this.again = true;
            }
          }
          if (r.dirty === row.dirty)
            await this.rows.put({
              id: r.id,
              data: r.data,
              version,
              removed: r.removed,
            });
          else {
            await this.rows.put({
              ...r,
              version,
              baseData: row.data,
              successor: row.successor ? undefined : r.successor,
            });
            this.again = true;
          }
        });
      } catch (e) {
        if (!(e instanceof SyncError) || e.status === 401) throw e;
        if (e.status === 409) stale.set(row.id, row.dirty);
        else if ([400, 403, 413, 422].includes(e.status)) {
          await this.rows
            .where("dirty")
            .equals(row.dirty)
            .modify({ blocked: e.message });
        } else interrupted = true;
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
      return {
        ...entry,
        updated: new Date().toLocaleString(),
        data: validate(data),
      };
    });
    const map = new Map(remote.map((r) => [r.id, r]));
    const visible = new Set(map.keys());
    await this.transaction("rw", this.rows, async () => {
      for (const r of await this.rows.toArray()) {
        const incoming = map.get(r.id);
        if (!r.dirty) {
          if (!incoming) await this.rows.delete(r.id);
          continue;
        }
        map.delete(r.id);
        const rejected = stale.get(r.id) === r.dirty;
        if (
          !rejected &&
          (!r.conflict || r.resolving) &&
          !(r.waitingFor && incoming)
        )
          continue;
        if (!incoming && r.removed && rejected) {
          await this.rows.delete(r.id);
          continue;
        }
        if (incoming && !incoming.shared && !r.removed && !r.conflict) {
          if (same(incoming.data, r.data)) {
            await this.rows.put(incoming);
            continue;
          }
          const data =
            r.baseData && mergeChanges(r.baseData, r.data, incoming.data);
          if (data) {
            if (same(data, incoming.data)) {
              await this.rows.put(incoming);
              continue;
            }
            let valid = true;
            try {
              validate(data);
            } catch {
              valid = false;
            }
            if (
              valid &&
              incoming.version > r.version &&
              (!r.successor || visible.has(r.successor.id))
            ) {
              await this.rows.put({
                ...r,
                data,
                successor: undefined,
                version: incoming.version,
                baseData: incoming.data,
                dirty: crypto.randomUUID(),
                waitingFor: undefined,
              });
              this.again = true;
              continue;
            }
          }
        }
        await this.rows.put({
          ...r,
          conflict: true,
          resolving: false,
          waitingFor: undefined,
          remote: incoming?.data,
          version: incoming?.version || r.version,
          shared: incoming?.shared,
          owner: incoming?.owner,
          successor:
            r.successor && visible.has(r.successor.id)
              ? undefined
              : r.successor,
        });
      }
      await this.rows.bulkPut([...map.values()]);
    });
    if (this.paused) return;
    localStorage.setItem(
      "dayvale-refresh-" + this.account,
      new Date().toISOString(),
    );
    this.report(interrupted ? "Sync interrupted · Retry" : "Synced");
  }
}
