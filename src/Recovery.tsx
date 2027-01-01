import { useEffect, useState } from "react";
import { ArchiveRestore, Download, Trash2 } from "lucide-react";
import {
  backup,
  stableId,
  parseBackup,
  prepare,
  preview,
  retention,
  type Policy,
} from "./backup";
import { cloud, type Planner } from "./store";
import { type Entry, type Row } from "./model";
import { Modal } from "./ui";

function bytes(n: number) {
  return n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(1) + " MB";
}
export function Recovery({
  db,
  rows,
  profile,
  close,
}: {
  db: Planner;
  rows: Row[];
  profile: Entry;
  close: (message: string) => void;
}) {
  const key = "dayvale-export-" + db.account;
  const [last, setLast] = useState(() => localStorage.getItem(key));
  const [usage, setUsage] = useState("");
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [review, setReview] = useState<{
    file: Awaited<ReturnType<typeof prepare>>;
    snapshot: Row[];
  }>();
  const [settings, select] = useState(false),
    [policy, choose] = useState<Policy>("skip");
  const [trash, open] = useState(false);
  const deleted = rows
    .filter(
      (r) => r.removed && r.deletedAt && r.deletedAt + retention > Date.now(),
    )
    .sort((a, b) => b.deletedAt! - a.deletedAt!);
  useEffect(() => {
    let active = true;
    navigator.storage
      ?.estimate?.()
      .then(({ usage, quota }) => {
        if (active && usage !== undefined)
          setUsage(
            bytes(usage) +
              (quota ? " of " + bytes(quota) : "") +
              " used by this site",
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [rows]);
  const drafts = Object.keys(localStorage).filter((k) =>
    k.startsWith("draft-" + db.account + "-"),
  ).length;
  const conflicts = rows.filter((r) => r.conflict).length;
  async function run(action: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function download() {
    const data = {
      ...backup(rows, profile),
      workspace: await stableId("workspace", db.account),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
    a.download = "Dayvale-" + data.exportedAt.replaceAll(":", "-") + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    localStorage.setItem(key, data.exportedAt);
    setLast(data.exportedAt);
  }
  if (trash)
    return (
      <Modal
        title="Trash"
        close={() => {
          open(false);
          fail("");
        }}
      >
        <p>
          Deleted entries stay on this device for 30 days. Restoring brings back
          the last saved version.
        </p>
        {deleted.map((r) => (
          <div className="recovery-item" key={r.id}>
            <div>
              {r.data.title}
              <small>
                {r.data.kind} · Expires{" "}
                {new Date(r.deletedAt! + retention).toLocaleString()}
              </small>
            </div>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (Date.now() >= r.deletedAt! + retention)
                    throw Error("Recovery period ended.");
                  await db.localChange(
                    [r],
                    [{ id: r.id, data: r.data, version: 0 }],
                  );
                  close("Restored · " + r.data.title);
                })
              }
            >
              <ArchiveRestore size={16} />
              Restore
            </button>
          </div>
        ))}
        {!deleted.length && <p>Trash is empty.</p>}
        {error && <p role="alert">{error}</p>}
      </Modal>
    );
  if (review) {
    const { file, snapshot } = review;
    const plan = preview(file, snapshot, policy, settings);
    const skipped = plan.decisions.length - plan.writes.length;
    return (
      <Modal
        title="Review backup"
        close={() => {
          if (!busy) {
            setReview(undefined);
            fail("");
          }
        }}
      >
        <p>{file.label}</p>
        <h3>
          {plan.writes.length} to save · {skipped} to skip
        </h3>
        <label>
          Existing IDs
          <select
            value={policy}
            onChange={(ev) => choose(ev.target.value as Policy)}
          >
            <option value="skip">Keep current entries and deletions</option>
            {!cloud && (
              <option value="replace">
                Replace changed entries and restore deleted ones
              </option>
            )}
            <option value="copy">
              Import changed or deleted entries as private copies
            </option>
          </select>
        </label>
        {file.profile && (
          <label className="flex">
            <input
              type="checkbox"
              checked={settings}
              onChange={(ev) => select(ev.target.checked)}
            />
            Restore preferences and layout · {file.profile.title} ·{" "}
            {file.profile.zone}
          </label>
        )}
        <div className="decisions">
          {plan.decisions.map(({ entry, reason, write }) => (
            <div key={entry.id} className="recovery-item">
              <div>
                {entry.title}
                <small>
                  {entry.kind} · {entry.day || "No date"}
                </small>
              </div>
              <strong>
                {write ? "Save" : "Skip"} · {reason}
              </strong>
            </div>
          ))}
        </div>
        <p>
          Only the listed changes will be made. Other entries stay in place.
        </p>
        {(error || plan.error) && <p role="alert">{error || plan.error}</p>}
        <div className="line">
          <button
            disabled={busy}
            onClick={() => {
              setReview(undefined);
              fail("");
            }}
          >
            Cancel
          </button>
          <button
            className="primary"
            disabled={busy || !!plan.error || !plan.writes.length}
            onClick={() =>
              run(async () => {
                if (
                  policy === "replace" &&
                  !confirm(
                    "Replace the indicated entries with the backup versions?",
                  )
                )
                  return;
                await db.applyImport(snapshot, plan.writes);
                close("Saved " + plan.writes.length + " · Skipped " + skipped);
              })
            }
          >
            Apply import
          </button>
        </div>
      </Modal>
    );
  }
  return (
    <section className="recovery">
      <h3>Planner data</h3>
      <p>
        {usage ||
          bytes(new Blob([JSON.stringify(rows)]).size) + " of planner records"}
        <br />
        Last export · {last ? new Date(last).toLocaleString() : "Never"}
      </p>
      <p>
        Keep the JSON file private. It includes personal entries, goal images,
        preferences and layout. It excludes Trash, drafts, permissions and
        entries owned by others.
      </p>
      {!!drafts && (
        <p role="alert">
          {drafts} unsaved draft(s). Save them before exporting.
        </p>
      )}
      {!!conflicts && (
        <p role="alert">
          Resolve {conflicts} conflict(s) first. Only device versions are
          exported.
        </p>
      )}
      <div className="fields">
        <button
          className="primary"
          disabled={busy}
          onClick={() => run(async () => download())}
        >
          <Download size={16} />
          Export backup
        </button>
        {!cloud && (
          <button
            onClick={() => {
              open(true);
              fail("");
            }}
          >
            <Trash2 size={16} />
            Trash ({deleted.length})
          </button>
        )}
      </div>
      <label>
        Import Planner or Dayvale JSON
        <input
          disabled={busy}
          type="file"
          accept=".json"
          onChange={(ev) => {
            const f = ev.target.files?.[0];
            ev.target.value = "";
            if (f)
              void run(async () => {
                const archive = await parseBackup(await f.text(), db.account);
                for (const e of archive.entries)
                  if (e.image) {
                    const img = new Image();
                    img.src = e.image;
                    try {
                      await img.decode();
                    } catch {
                      throw Error(
                        "Unreadable goal image. No entries imported.",
                      );
                    }
                  }
                const file = await prepare(archive, db.account);
                choose("skip");
                select(false);
                setReview({ file, snapshot: await db.rows.toArray() });
              });
          }}
        />
      </label>
      {busy && <p role="status">Checking backup…</p>}
      {error && <p role="alert">{error} No records changed.</p>}
    </section>
  );
}
