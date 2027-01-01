import { useState } from "react";
import type { Entry, Row } from "./model";
import { same } from "./backup";
import type { Planner } from "./store";

function value(key: string, v: unknown) {
  if (v === undefined) return "None";
  if (key === "image" && typeof v === "string")
    return <img src={v} alt="Goal photo" width="120" />;
  if (key === "steps" && Array.isArray(v))
    return v.map((s) => (s.done ? "☑ " : "☐ ") + s.text).join("\n");
  if (key === "logs" && v && typeof v === "object")
    return Object.entries(v)
      .map(([day, n]) => day + " · " + n)
      .join("\n");
  if (key === "layout" && Array.isArray(v))
    return v
      .map((w) =>
        [
          w.name,
          w.hidden ? "hidden" : "visible",
          w.wide ? "wide" : "compact",
        ].join(" · "),
      )
      .join("\n");
  return typeof v === "object"
    ? JSON.stringify(v, null, 2)
    : String(v) || "Empty";
}
export function SyncReview({
  db,
  row: r,
  edit,
}: {
  db: Planner;
  row: Row;
  edit: () => void;
}) {
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const fields = [
    ...new Set([...Object.keys(r.data), ...Object.keys(r.remote ?? {})]),
  ] as (keyof Entry)[];
  const run = async (action: Parameters<Planner["resolve"]>[1]) => {
    if (
      action === "cloud" &&
      !confirm("Discard the device change and use the latest cloud version?")
    )
      return;
    wait(true);
    fail("");
    try {
      await db.resolve(r, action);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  };
  return (
    <fieldset className="sync-review" disabled={busy}>
      <legend>
        {r.conflict ? "Review changes" : "Blocked"} ·{" "}
        {r.data.title || r.data.kind}
      </legend>
      {r.blocked && (
        <>
          <p>{r.blocked}</p>
          <p>
            {r.data.day || "Unscheduled"} · {r.data.kind}
            {r.removed ? " · Pending deletion" : ""}
          </p>
          {r.data.note && <p>{r.data.note}</p>}
        </>
      )}
      {r.conflict && (
        <>
          <p>
            Device · {r.removed ? "Deleted" : "Saved"} / Cloud ·{" "}
            {r.remote ? "Saved" : "Deleted or unavailable"}
          </p>
          {fields
            .filter(
              (k) =>
                k !== "id" && (r.removed || !same(r.data[k], r.remote?.[k])),
            )
            .map((k) => (
              <div key={k}>
                <strong>{k}</strong>
                <div>Device · {value(k, r.data[k])}</div>
                <div>Cloud · {value(k, r.remote?.[k])}</div>
              </div>
            ))}
          {r.resolving && (
            <p>
              Device choice awaiting confirmation. Both versions are saved
              locally.
            </p>
          )}
          <button onClick={() => run("cloud")}>Use cloud</button>
          {r.remote && !r.shared && !r.resolving && (
            <button onClick={() => run("device")}>
              {r.removed ? "Confirm deletion" : "Use device"}
            </button>
          )}
          {r.data.kind !== "Profile" && (
            <button onClick={() => run("copy")}>Keep private copy</button>
          )}
        </>
      )}
      {r.blocked && !r.conflict && (
        <>
          {!r.removed && r.data.kind !== "Profile" && (
            <button onClick={edit}>Edit entry</button>
          )}
          {r.data.pin && (
            <button onClick={() => run("unpin")}>Keep without pin</button>
          )}
          {r.data.source && (
            <button onClick={() => run("detach")}>Make standalone task</button>
          )}
        </>
      )}
      {(r.blocked || r.resolving) && (
        <button onClick={() => run("retry")}>Retry change</button>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
