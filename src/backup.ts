import {
  defaults,
  kinds,
  legacy,
  validate,
  type Entry,
  type Row,
} from "./model.ts";

export const retention = 30 * 86400000;
export const profileId = (account: string) =>
  account === "local" ? "local-profile" : account;
export const personal = (r: Row) =>
  !r.removed && (!r.role || r.role === "owner");

function counts(items: Entry[]) {
  return Object.fromEntries(
    kinds.map((k) => [k, items.filter((e) => e.kind === k).length]),
  );
}
export function backup(rows: Row[], profile: Entry) {
  const entries = rows
    .filter((r) => personal(r) && r.data.kind !== "Profile")
    .map((r) => r.data);
  const {
    title,
    week = 1,
    quiet = false,
    layout = defaults,
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  } = profile;
  return {
    dayvale: 2,
    exportedAt: new Date().toISOString(),
    counts: counts(entries),
    entries,
    preferences: {
      title,
      week,
      quiet,
      layout,
      zone,
      ...(profile.priorityNames
        ? { priorityNames: profile.priorityNames }
        : {}),
    },
  };
}
function normalized(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export const same = (a: unknown, b: unknown) => normalized(a) === normalized(b);

async function digest(text: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function stableId(namespace: string, id: string) {
  const hex = await digest(JSON.stringify([namespace, id]));
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "4" + hex.slice(13, 16),
    "8" + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

export type Archive = {
  entries: Entry[];
  profile?: Entry;
  label: string;
  workspace?: string;
};
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function parseBackup(
  raw: string,
  account: string,
): Promise<Archive> {
  const x = JSON.parse(raw);
  if (!x || typeof x !== "object" || Array.isArray(x))
    throw Error("Choose a planner backup.");
  let entries: Entry[],
    profile: Entry | undefined,
    label = "Planner.html";
  if (x.dayvale === undefined) {
    entries = legacy(x);
    // Match the original importer's IDs for existing local imports.
    const token = await digest(raw);
    entries.forEach((e, i) => {
      e.id = [
        token.slice(0, 8),
        token.slice(8, 12),
        "4" + token.slice(13, 16),
        "8" + token.slice(17, 20),
        i.toString(16).padStart(12, "0"),
      ].join("-");
    });
  } else {
    if (![1, 2].includes(x.dayvale) || !Array.isArray(x.entries))
      throw Error("Unsupported backup version or missing entry list.");
    entries = x.entries;
    label = "Dayvale v" + x.dayvale;
    if (x.dayvale === 2) {
      if (
        typeof x.exportedAt !== "string" ||
        !Number.isFinite(Date.parse(x.exportedAt))
      )
        throw Error("Missing backup date.");
      label += " · " + new Date(x.exportedAt).toLocaleString();
      if (x.preferences !== undefined) {
        if (
          !x.preferences ||
          typeof x.preferences !== "object" ||
          Object.keys(x.preferences).some(
            (k) =>
              ![
                "title",
                "zone",
                "quiet",
                "layout",
                "week",
                "priorityNames",
              ].includes(k),
          )
        )
          throw Error("Invalid preferences.");
        profile = validate({
          ...x.preferences,
          id: profileId(account),
          kind: "Profile",
          day: "",
        });
      }
    }
  }
  const ids = new Set<string>();
  for (const [i, e] of entries.entries()) {
    try {
      validate(e);
      if (
        e.kind === "Profile" ||
        e.id === profileId(account) ||
        !uuid.test(e.id) ||
        ids.has(e.id) ||
        (e.source !== undefined && !uuid.test(e.source))
      )
        throw Error("Invalid or repeated ID.");
      ids.add(e.id);
    } catch (err) {
      throw Error("Invalid entry " + (i + 1) + ". " + String(err));
    }
  }
  const byId = new Map(entries.map((e) => [e.id, e]));
  const checked = new Set<string>();
  for (const e of entries) {
    let current: Entry | undefined = e;
    const path = new Set<string>();
    while (current?.source && !checked.has(current.id)) {
      if (path.has(current.id))
        throw Error("A recurring task links to itself.");
      path.add(current.id);
      current = byId.get(current.source);
      if (current && current.kind !== "Task")
        throw Error("Invalid recurring task link.");
    }
    for (const id of path) checked.add(id);
  }
  if (x.dayvale === 2 && !same(counts(entries), x.counts))
    throw Error("Entry totals do not match this backup.");
  if (
    x.workspace !== undefined &&
    (typeof x.workspace !== "string" || !uuid.test(x.workspace))
  )
    throw Error("Invalid backup workspace.");
  return { entries, profile, label, workspace: x.workspace };
}

export type Policy = "skip" | "replace" | "copy";
export type Decision = { entry: Entry; reason: string; write: boolean };
export function checkSchedule(entries: Entry[]) {
  const journals = new Set<string>(),
    pins = new Map<string, number>(),
    sources = new Set<string>();
  for (const e of entries) {
    if (e.kind === "Journal") {
      if (journals.has(e.day))
        throw Error(
          "A reflection already exists for " +
            e.day +
            ". Change its date before restoring.",
        );
      journals.add(e.day);
    }
    if (e.kind === "Task" && e.pin) {
      const n = (pins.get(e.day) || 0) + 1;
      if (n > 3)
        throw Error(
          "Unpin a priority before restoring tasks for " +
            (e.day || "unscheduled dates") +
            ".",
        );
      pins.set(e.day, n);
    }
    if (e.source) {
      if (sources.has(e.source))
        throw Error("A repeat already exists for this task.");
      sources.add(e.source);
    }
  }
}

// A private copy gets stable IDs so retries cannot generate more copies.
export async function prepare(archive: Archive, account: string) {
  // Untagged archives keep their original local behavior. Cloud imports
  // default to a destination namespace unless the originating account matches.
  const destination = await stableId("workspace", account);
  if (
    archive.workspace !== destination &&
    (account !== "local" || archive.workspace)
  ) {
    const ids = new Map<string, string>();
    for (const e of archive.entries) {
      for (const key of [e.id, e.source, e.goalId])
        if (key && !ids.has(key))
          ids.set(key, await stableId("import:" + account, key));
    }
    archive = {
      ...archive,
      label: archive.label + " · Private copies for this workspace",
      entries: archive.entries.map((e) => ({
        ...e,
        id: ids.get(e.id)!,
        ...(e.source ? { source: ids.get(e.source) } : {}),
        ...(e.goalId ? { goalId: ids.get(e.goalId) } : {}),
      })),
    };
  } else if (archive.workspace)
    archive = { ...archive, label: archive.label + " · Original workspace" };
  const copies = new Map<string, string>();
  for (const e of archive.entries)
    copies.set(e.id, await stableId("copy:" + account, e.id));
  return { ...archive, copies };
}
export function preview(
  file: Awaited<ReturnType<typeof prepare>>,
  rows: Row[],
  policy: Policy,
  settings: boolean,
) {
  const existing = new Map(rows.map((r) => [r.id, r]));
  const copied = new Set(
    file.entries
      .filter((e) => {
        const old = existing.get(e.id);
        return policy === "copy" && old && (old.removed || !same(old.data, e));
      })
      .map((e) => e.id),
  );
  // Copy the whole series if a single occurrence differs. A partial copy
  // would either point back into the old series or create two successors.
  if (copied.size) {
    const parent = new Map<string, string>(),
      child = new Map<string, string>();
    for (const e of file.entries)
      if (e.source && file.copies.has(e.source)) {
        parent.set(e.id, e.source);
        child.set(e.source, e.id);
      }
    for (const id of copied) {
      const previous = parent.get(id),
        next = child.get(id);
      if (previous) copied.add(previous);
      if (next) copied.add(next);
    }
  }
  let error = "";
  const decisions: Decision[] = [];
  const active = new Map(rows.filter(personal).map((r) => [r.id, r.data]));
  for (const original of file.entries) {
    const entry = { ...original };
    if (copied.has(entry.id)) entry.id = file.copies.get(entry.id)!;
    if (entry.goalId && copied.has(entry.goalId))
      entry.goalId = file.copies.get(entry.goalId);
    if (entry.source && copied.has(entry.source))
      entry.source = file.copies.get(entry.source);
    const old = existing.get(entry.id);
    let reason = "New",
      write = true;
    if (old) {
      reason = old.removed
        ? "Deleted"
        : same(old.data, entry)
          ? "Identical"
          : "Changed";
      write =
        policy === "replace" &&
        reason !== "Identical" &&
        !old.shared &&
        !old.conflict &&
        old.data.kind === entry.kind;
      if (write) reason = old.removed ? "Restore" : "Replace";
    } else if (original.id !== entry.id) reason = "Private copy";
    if (write) active.set(entry.id, entry);
    decisions.push({ entry, reason, write });
  }
  if (settings && file.profile) {
    const entry = file.profile,
      old = existing.get(entry.id);
    if (old?.conflict || (old && old.data.kind !== "Profile"))
      error = "Resolve settings changes before importing.";
    const write = !old || !same({ ...old.data, day: "" }, entry);
    decisions.push({
      entry,
      reason: write ? "Apply preferences" : "Identical",
      write,
    });
  }
  try {
    if (new Set(decisions.map((d) => d.entry.id)).size !== decisions.length)
      throw Error("Overlapping backup IDs. Choose a different import option.");
    checkSchedule([...active.values()]);
  } catch (e) {
    error = String(e);
  }
  return {
    decisions,
    error,
    writes: decisions.filter((d) => d.write).map((d) => d.entry),
  };
}
