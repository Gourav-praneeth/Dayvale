import { useState } from "react";
import { Plus, Trash2, Share2, X } from "lucide-react";
import { type Entry, type Row, percent, fresh, kinds, date } from "./model";
import { cloud } from "./store";
import { Modal } from "./ui";
export const feelings = ["Awful", "Low", "Okay", "Good", "Great"];
export async function photo(file: File) {
  const img = await createImageBitmap(file),
    canvas = document.createElement("canvas");
  const scale = Math.min(1, 880 / Math.max(img.width, img.height));
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.75);
}
export function Editor({
  initial,
  row,
  close,
  save,
  share,
  account,
  online,
}: {
  initial: Entry;
  row?: Row;
  close: () => void;
  save: (entry: Entry, remove?: boolean) => Promise<void>;
  share: () => void;
  account: string;
  online: boolean;
}) {
  const draft =
    "draft-" +
    account +
    "-" +
    (row ? initial.id : "new-" + initial.kind + "-" + initial.day);
  const [original] = useState(row);
  const [restored] = useState(() =>
    row?.shared ? null : JSON.parse(localStorage.getItem(draft) || "null"),
  );
  const [baseline] = useState(
    () => restored?.baseline ?? JSON.stringify(original?.data ?? null),
  );
  const [e, set] = useState<Entry>(() => restored?.entry || initial);
  const [error, err] = useState(""),
    [busy, wait] = useState(false);
  const patch = (p: Partial<Entry>) => {
    const next = { ...e, ...p };
    set(next);
    if (row?.shared) return;
    try {
      localStorage.setItem(draft, JSON.stringify({ entry: next, baseline }));
    } catch {
      err("Draft storage is full. Save now or copy your text.");
    }
  };
  const { kind, steps = [], days = [] } = e,
    task = kind === "Task",
    event = kind === "Event",
    journal = kind === "Journal",
    goal = kind === "Goal",
    habit = kind === "Habit";
  const locked = row?.role === "view" || (!!row?.shared && !online);
  const submit = async (remove = false) => {
    wait(true);
    try {
      if (
        baseline !== JSON.stringify(row?.data ?? null) ||
        !!original?.shared !== !!row?.shared
      )
        throw Error(
          "This item changed while you were editing. Copy your new text, then close and reopen it to review the latest version.",
        );
      if (!remove && task && e.time && !e.day && !e.blockDay)
        throw Error("Select a date for this block.");
      if (
        !remove &&
        (event || task) &&
        e.time &&
        e.end &&
        (!e.time || e.end <= e.time)
      )
        throw Error("Choose an end after the start.");
      if (!remove && row?.shared && !online)
        throw Error("Connect before editing shared items.");
      if (!remove && !journal && !e.title.trim()) throw Error("Enter a title.");
      await save(
        {
          ...e,
          ...((task || event) && !e.time
            ? {
                ...(task ? { blockDay: undefined } : {}),
                end: undefined,
                reminder: undefined,
              }
            : {}),
          title: e.title.trim() || "Reflection",
        },
        remove,
      );
      localStorage.removeItem(draft);
      close();
    } catch (x) {
      err(String(x));
    } finally {
      wait(false);
    }
  };
  return (
    <Modal
      title={(locked ? "View " : row ? "Edit " : "New ") + kind.toLowerCase()}
      close={() => {
        if (
          !locked &&
          localStorage.getItem(draft) &&
          !confirm("Discard unsaved changes?")
        )
          return;
        localStorage.removeItem(draft);
        close();
      }}
    >
      {row?.shared && (
        <small>
          {row.owner} · {locked ? "Read only" : "Shared"} · Updated{" "}
          {row.updated}
        </small>
      )}
      {restored && <p>Recovered your unsaved draft.</p>}
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={locked || busy}>
          {!row && (
            <div className="tabs">
              {kinds.map((k) => (
                <button
                  type="button"
                  className={kind === k ? "selected" : ""}
                  key={k}
                  onClick={() => {
                    localStorage.removeItem(draft);
                    set({
                      ...fresh(k, e.day || date()),
                      id: e.id,
                      title: e.title,
                      note: e.note,
                    });
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
          <label>
            {journal ? "Heading (optional)" : "Title"}
            <input
              required={!journal}
              autoFocus
              value={e.title}
              maxLength={200}
              placeholder={
                journal ? "Reflection" : "Name your " + kind.toLowerCase()
              }
              onChange={(ev) => patch({ title: ev.target.value })}
            />
          </label>
          <div className="fields">
            <label>
              {habit ? "Starts" : goal || task ? "Due date" : "Date"}
              <input
                required={!task && !goal}
                type="date"
                value={e.day}
                onChange={(ev) => patch({ day: ev.target.value })}
              />
            </label>
            {(event || task) && (
              <label>
                {task ? "Time block" : "Start"}
                <input
                  type="time"
                  value={e.time || ""}
                  onChange={(ev) => patch({ time: ev.target.value })}
                />
              </label>
            )}
            {(event || task) && e.time && (
              <label>
                End
                <input
                  type="time"
                  value={e.end || ""}
                  onChange={(ev) => patch({ end: ev.target.value })}
                />
              </label>
            )}
          </div>
          {task && e.time && (
            <label>
              Scheduled date
              <input
                type="date"
                value={e.blockDay || e.day}
                onChange={(ev) => patch({ blockDay: ev.target.value })}
              />
            </label>
          )}
          {e.time && (event || task) && (
            <label>
              In-app reminder
              <select
                value={e.reminder ?? -1}
                onChange={(ev) => patch({ reminder: +ev.target.value })}
              >
                {[-1, 0, 5, 15, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n === -1 ? "None" : n ? n + " min before" : "At start"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {task && (
            <>
              <div className="fields">
                <label>
                  List
                  <input
                    placeholder="Personal"
                    value={e.list || ""}
                    onChange={(ev) => patch({ list: ev.target.value })}
                  />
                </label>
                <label>
                  Repeat
                  <select
                    value={e.repeat || ""}
                    onChange={(ev) => patch({ repeat: ev.target.value })}
                  >
                    <option value="">Never</option>
                    <option>Daily</option>
                    <option>Weekly</option>
                    <option>Monthly</option>
                  </select>
                </label>
              </div>
              <label className="flex">
                <input
                  type="checkbox"
                  checked={!!e.pin}
                  onChange={(ev) => patch({ pin: ev.target.checked })}
                />
                Pin to priorities
              </label>
            </>
          )}
          {(task || goal) && (
            <div>
              <b>{task ? "Subtasks or checklist" : "Milestones"}</b>
              {steps.map((s, i) => (
                <div className="line" key={i}>
                  <input
                    type="checkbox"
                    checked={s.done}
                    onChange={() =>
                      patch({
                        steps: steps.map((t) =>
                          s === t ? { ...s, done: !s.done } : t,
                        ),
                      })
                    }
                  />
                  <input
                    required
                    value={s.text}
                    onChange={(ev) =>
                      patch({
                        steps: steps.map((t) =>
                          s === t ? { ...s, text: ev.target.value } : t,
                        ),
                      })
                    }
                  />
                  <button
                    aria-label="Remove step"
                    type="button"
                    onClick={() =>
                      patch({ steps: steps.filter((t) => s !== t) })
                    }
                  >
                    <X />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  patch({ steps: [...steps, { text: "", done: false }] })
                }
              >
                <Plus /> Add {task ? "subtask" : "milestone"}
              </button>
            </div>
          )}
          {goal && (
            <>
              <label>
                Progress · {percent(e)}%
                <input
                  type="range"
                  disabled={!!steps.length}
                  value={percent(e)}
                  onChange={(ev) => patch({ progress: +ev.target.value })}
                />
              </label>
              <label>
                Vision image
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (ev) => {
                    const f = ev.target.files?.[0];
                    if (f)
                      try {
                        patch({ image: await photo(f) });
                      } catch {
                        err("Cannot open this image.");
                      }
                  }}
                />
              </label>
              {e.image && (
                <button type="button" onClick={() => patch({ image: "" })}>
                  <img width="70" src={e.image} alt="Vision" /> Remove image
                </button>
              )}
            </>
          )}
          {habit && (
            <>
              <div className="fields">
                <label>
                  Target
                  <input
                    type="number"
                    min="1"
                    required
                    value={e.target ?? 1}
                    onChange={(ev) => patch({ target: +ev.target.value })}
                  />
                </label>
                <label>
                  Unit
                  <input
                    placeholder="times"
                    value={e.unit || ""}
                    onChange={(ev) => patch({ unit: ev.target.value })}
                  />
                </label>
                <label>
                  Period
                  <select
                    value={e.period || "Daily"}
                    onChange={(ev) => patch({ period: ev.target.value })}
                  >
                    <option>Daily</option>
                    <option>Weekly</option>
                    <option>Monthly</option>
                  </select>
                </label>
              </div>
              <label>Eligible days · leave blank for all</label>
              <div className="tabs">
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    className={days.includes(i) ? "selected" : ""}
                    onClick={() =>
                      patch({
                        days: days.includes(i)
                          ? days.filter((n) => n !== i)
                          : [...days, i],
                      })
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
              <label>
                Missed periods allowed per streak
                <input
                  type="number"
                  min="0"
                  max="31"
                  value={e.grace || 0}
                  onChange={(ev) => patch({ grace: +ev.target.value })}
                />
              </label>
              <label className="flex">
                <input
                  type="checkbox"
                  checked={!!e.paused}
                  onChange={() => patch({ paused: !e.paused })}
                />{" "}
                Pause habit
              </label>
            </>
          )}
          {journal && (
            <>
              <b>Mood</b>
              <div className="tabs">
                {feelings.map((f, i) => (
                  <button
                    key={f}
                    className={i === e.mood ? "selected" : ""}
                    type="button"
                    onClick={() => patch({ mood: i })}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </>
          )}
          <label>
            {journal ? "What stood out today?" : "Notes"}
            <textarea
              rows={journal ? 7 : 2}
              value={e.note || ""}
              onChange={(ev) => patch({ note: ev.target.value })}
            />
          </label>
          {!locked && (
            <div className="line">
              {row && (!row.role || row.role === "owner") && (
                <>
                  <button
                    className="danger"
                    type="button"
                    onClick={() =>
                      confirm(
                        cloud
                          ? "Delete this entry?"
                          : "Move the last saved version to Trash for 30 days?",
                      ) && submit(true)
                    }
                  >
                    <Trash2 /> Delete
                  </button>
                  {cloud && (
                    <button
                      type="button"
                      onClick={() => {
                        if (localStorage.getItem(draft))
                          err("Save changes before sharing.");
                        else share();
                      }}
                    >
                      <Share2 /> Share
                    </button>
                  )}
                </>
              )}
              <button className="primary ml-auto" type="submit">
                Save {kind.toLowerCase()}
              </button>
            </div>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
