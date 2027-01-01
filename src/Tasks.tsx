import { useState, type ReactNode } from "react";
import { Copy, SlidersHorizontal } from "lucide-react";
import { type Entry, shift, percent, habit } from "./model";
import { fmtDay, overdue, weekDays, wallClock } from "./planning";
import { Modal } from "./ui";
type Action = "move" | "complete" | "delete" | "duplicate" | "pin" | "unpin";
export type Batch = (
  items: Entry[],
  action: Action,
  day?: string,
  blocks?: boolean,
  pin?: boolean,
) => Promise<void>;
type Base = { tasks: Entry[]; today: string; batch: Batch };
export function Move({
  items,
  today,
  initial,
  batch,
  close,
}: {
  items: Entry[];
  today: string;
  initial: string;
  batch: Batch;
  close: () => void;
}) {
  const [day, pick] = useState(initial),
    [blocks, move] = useState(false),
    [pin, setPin] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const separate = items.filter((t) => t.blockDay && t.time);
  return (
    <Modal title="Reschedule tasks" close={close}>
      <p>
        {items.length} selected · {items.map((t) => t.title).join(", ")}
      </p>
      <div className="tabs">
        {[today, shift(today, 1)].map((d, i) => (
          <button
            key={d}
            className={day === d ? "selected" : ""}
            onClick={() => pick(d)}
          >
            {i ? "Tomorrow" : "Today"}
          </button>
        ))}
      </div>
      <label>
        Pick date
        <input
          type="date"
          value={day}
          onChange={(ev) => pick(ev.target.value)}
        />
      </label>
      {!!separate.length && (
        <label className="flex">
          <input
            type="checkbox"
            checked={blocks}
            onChange={(ev) => move(ev.target.checked)}
          />
          Move {separate.length} separate time block(s) to this date
        </label>
      )}
      <label className="flex">
        <input
          type="checkbox"
          checked={pin}
          onChange={(ev) => setPin(ev.target.checked)}
        />
        Pin these tasks as priorities (up to three per day)
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="line">
        <button onClick={close}>
          {items.every((t) => overdue(t, today)) ? "Leave overdue" : "Cancel"}
        </button>
        <button
          disabled={!day || busy}
          className="primary"
          onClick={async () => {
            wait(true);
            try {
              await batch(items, "move", day, blocks, pin || undefined);
              close();
            } catch (e) {
              fail(String(e));
            } finally {
              wait(false);
            }
          }}
        >
          Move tasks
        </button>
      </div>
    </Modal>
  );
}
export function TaskList({
  names,
  capture,
  tasks,
  today,
  batch,
  initial,
  row,
  local,
}: {
  names: string[];
  capture: () => void;
  initial: string;
  local: boolean;
  row: (e: Entry) => ReactNode;
} & Base) {
  const [filter, filterBy] = useState(initial),
    [query, search] = useState(""),
    [sort, order] = useState("Due date"),
    [list, category] = useState(""),
    [rank, priority] = useState(""),
    [tag, choose] = useState(""),
    [ids, select] = useState<string[]>([]),
    [moving, move] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const tags = (t: Entry) =>
    (t.tags || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const options = (values: string[]) =>
    [...new Set(values.filter(Boolean))]
      .sort()
      .map((x) => <option key={x}>{x}</option>);
  const matches = tasks.filter(
    (t) =>
      (filter === "All" ||
        (filter === "Overdue" && overdue(t, today)) ||
        (filter === "Today" && t.day === today) ||
        (filter === "Upcoming" && t.day > today && !t.done) ||
        (filter === "Inbox" && !t.day && !t.done) ||
        (filter === "Done" && t.done)) &&
      (!list || list === t.list) &&
      (!rank || Number(rank) === (t.priority || 0)) &&
      (!tag || tags(t).includes(tag)) &&
      [t.title, t.note, t.list, t.tags]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  matches.sort((a, b) =>
    sort === "Priority"
      ? (b.priority || 0) - (a.priority || 0)
      : sort === "Estimate"
        ? (a.minutes ?? Infinity) - (b.minutes ?? Infinity)
        : sort === "Title"
          ? a.title.localeCompare(b.title)
          : sort === "Completed"
            ? (b.completedAt || "").localeCompare(a.completedAt || "")
            : (a.day || "z").localeCompare(b.day || "z"),
  );
  const selected = matches.filter((t) => ids.includes(t.id));
  const run = async (items: Entry[], action: Action) => {
    if (!items.length || busy) return;
    if (
      action === "delete" &&
      !confirm("Move " + items.length + " tasks to Trash?")
    )
      return;
    wait(true);
    fail("");
    try {
      await batch(items, action);
      select([]);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  };
  return (
    <article className="tasklist">
      <div className="tabs tasktabs">
        {["All", "Overdue", "Today", "Upcoming", "Inbox", "Done"].map((n) => (
          <button
            key={n}
            className={filter === n ? "selected" : ""}
            onClick={() => {
              filterBy(n);
              select([]);
              order("Due date");
              fail("");
            }}
          >
            {n}
            {n === "Overdue" &&
              " · " + tasks.filter((t) => overdue(t, today)).length}
          </button>
        ))}
      </div>
      {filter === "Inbox" && (
        <button className="link" onClick={capture}>
          Add to inbox
        </button>
      )}
      <div className="tools">
        <input
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks, notes, lists or tags"
          value={query}
          onChange={(ev) => search(ev.target.value)}
        />
        <select
          aria-label="Sort tasks"
          value={sort}
          onChange={(ev) => order(ev.target.value)}
        >
          {["Due date", "Priority", "Estimate", "Title", "Completed"].map(
            (s) => (
              <option key={s} value={s}>
                Sort by {s.toLowerCase()}
              </option>
            ),
          )}
        </select>
      </div>
      <details>
        <summary>
          <SlidersHorizontal size={15} />
          Filters{[list, rank, tag].filter(Boolean).length ? " applied" : ""}
        </summary>
        <div className="fields">
          <label>
            List
            <select value={list} onChange={(ev) => category(ev.target.value)}>
              <option value="">All lists</option>
              {options(tasks.map((t) => t.list || ""))}
            </select>
          </label>
          <label>
            Tag
            <select value={tag} onChange={(ev) => choose(ev.target.value)}>
              <option value="">All tags</option>
              {options(tasks.flatMap(tags))}
            </select>
          </label>
          <label>
            Priority
            <select value={rank} onChange={(ev) => priority(ev.target.value)}>
              <option value="">Any priority</option>
              {[5, 4, 3, 2, 1, 0].map((n) => (
                <option key={n} value={n}>
                  {n ? "P" + n + " · " + names[n - 1] : "Unrated"}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              category("");
              priority("");
              choose("");
              search("");
            }}
          >
            Clear
          </button>
        </div>
      </details>
      {local && !!matches.length && (
        <div className="selection">
          <label className="flex">
            <input
              type="checkbox"
              aria-label="Select all visible"
              checked={selected.length === matches.length}
              onChange={(ev) =>
                select(ev.target.checked ? matches.map((t) => t.id) : [])
              }
            />
            {selected.length
              ? selected.length + " selected"
              : "Select all · " + matches.length}
          </label>
          {!!selected.length && (
            <>
              <button disabled={busy} onClick={() => move(true)}>
                Reschedule
              </button>
              <button
                disabled={busy || selected.every((t) => t.done)}
                onClick={() =>
                  run(
                    selected.filter((t) => !t.done),
                    "complete",
                  )
                }
              >
                Complete selected
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(selected, selected.every((t) => t.pin) ? "unpin" : "pin")
                }
              >
                {selected.every((t) => t.pin) ? "Unpin" : "Pin"}
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() => run(selected, "delete")}
              >
                Delete selected
              </button>
            </>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {matches.map((t) => (
        <div className="taskline" key={t.id}>
          {local && (
            <label className="taskselect">
              <input
                type="checkbox"
                aria-label={"Select " + t.title}
                checked={ids.includes(t.id)}
                onChange={(ev) =>
                  select(
                    ev.target.checked
                      ? [...ids, t.id]
                      : ids.filter((x) => x !== t.id),
                  )
                }
              />
            </label>
          )}
          {row(t)}
          {local && (
            <button
              disabled={busy}
              title="Duplicate"
              aria-label={"Duplicate " + t.title}
              onClick={() => run([t], "duplicate")}
            >
              <Copy size={16} />
            </button>
          )}
        </div>
      ))}
      {!matches.length && (
        <p>
          {filter === "Overdue"
            ? "No overdue tasks here."
            : "No matching tasks. Try another filter or add a task."}
        </p>
      )}
      {moving && (
        <Move
          items={selected}
          today={today}
          initial={today}
          close={() => {
            move(false);
            select([]);
          }}
          batch={batch}
        />
      )}
    </article>
  );
}

export type ReviewMode = "Plan day" | "Evening review" | "Weekly review";
export function Review({
  tasks,
  day,
  today,
  first,
  zone,
  habits,
  goals,
  mode,
  close,
  batch,
  reflect,
  create,
  week,
}: Base & {
  day: string;
  first: string;
  zone: string;
  habits: Entry[];
  goals: Entry[];
  mode: ReviewMode;
  close: () => void;
  reflect: () => void;
  create: (goal: Entry) => void;
  week: number;
}) {
  const [ids, select] = useState<string[]>([]),
    [moving, move] = useState(false),
    [error, fail] = useState("");
  const weekly = mode === "Weekly review",
    planning = mode === "Plan day",
    start = weekly ? first : day,
    end = weekly ? shift(first, 6) : day;
  const completed = tasks.filter(
    (t) =>
      t.done &&
      t.completedAt &&
      wallClock(new Date(t.completedAt), zone).day >= start &&
      wallClock(new Date(t.completedAt), zone).day <= end,
  );
  const unknown = tasks.filter(
    (t) => t.done && !t.completedAt && t.day >= start && t.day <= end,
  );
  const open = tasks
    .filter((t) => !t.done && (!t.day || t.day <= end))
    .sort((a, b) => (a.day || "z").localeCompare(b.day || "z"));
  const selected = open.filter((t) => ids.includes(t.id));
  const waiting = goals.filter(
    (g) => percent(g) < 100 && !tasks.some((t) => t.goalId === g.id && !t.done),
  );
  if (moving)
    return (
      <Move
        items={selected}
        today={today}
        initial={planning ? day : shift(end, 1)}
        batch={async (...args) => {
          await batch(...args);
          close();
        }}
        close={() => {
          move(false);
          select([]);
        }}
      />
    );
  return (
    <Modal title={mode} close={close}>
      <p>
        {fmtDay(start)}
        {weekly ? " – " + fmtDay(end) : ""}
      </p>
      {!planning && (
        <>
          <h3>Completed · {completed.length}</h3>
          {completed.map((t) => (
            <div className="line" key={t.id}>
              {t.title}
              <small>
                {fmtDay(wallClock(new Date(t.completedAt!), zone).day)}
              </small>
            </div>
          ))}
          {unknown.map((t) => (
            <p key={t.id}>{t.title} · Completion date unknown</p>
          ))}
          <h3>Habit results</h3>
          {habits
            .filter((h) => h.day <= end && !h.paused)
            .map((h) => {
              const days = (weekly ? weekDays(start) : [day]).filter(
                (d) =>
                  d >= h.day &&
                  d <= today &&
                  (!h.days?.length || h.days.includes(new Date(d).getUTCDay())),
              );
              const met = days.filter(
                (d) => habit(h, d, week).remaining === 0,
              ).length;
              const period = habit(h, end, week);
              return (
                <div className="line" key={h.id}>
                  {h.title}
                  <small>
                    {h.period === "Monthly" || h.period === "Weekly"
                      ? h.period + " · " + period.value + "/" + period.target
                      : met + "/" + days.length + " days"}
                  </small>
                </div>
              );
            })}
          {weekly && (
            <>
              <h3>Goals without a next task · {waiting.length}</h3>
              {waiting.map((g) => (
                <button key={g.id} className="link" onClick={() => create(g)}>
                  Add next task · {g.title}
                </button>
              ))}
            </>
          )}
        </>
      )}
      <h3>
        {planning ? "Choose up to three priorities" : "Open commitments"} ·{" "}
        {open.length}
      </h3>
      <p>
        {planning
          ? "Select tasks to schedule or pin."
          : "Select work to carry forward. Unselected tasks keep their dates."}
      </p>
      <div className="reviewList">
        {open.map((t) => (
          <label key={t.id} className="flex">
            <input
              type="checkbox"
              checked={ids.includes(t.id)}
              onChange={(ev) =>
                select(
                  ev.target.checked
                    ? [...ids, t.id]
                    : ids.filter((id) => id !== t.id),
                )
              }
            />
            {t.title}
            <small>
              {t.pin ? "Pinned · " : ""}
              {fmtDay(t.day)}
            </small>
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="fields">
        <button
          className="primary"
          disabled={!selected.length}
          onClick={() => move(true)}
        >
          {weekly
            ? "Plan next week"
            : planning
              ? "Schedule"
              : "Move to tomorrow"}
        </button>
        {planning && (
          <button
            disabled={!selected.length}
            onClick={async () => {
              try {
                const moveBlocks =
                  selected.some((t) => t.time && t.blockDay && t.day !== day) &&
                  confirm(
                    "Also move separate time blocks to this day? Cancel keeps the original blocks.",
                  );
                await batch(selected, "move", day, moveBlocks, true);
                close();
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            Pin for this day
          </button>
        )}
        {!planning && <button onClick={reflect}>Write reflection</button>}
      </div>
    </Modal>
  );
}
