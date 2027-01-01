import { useState, type ReactNode } from "react";
import { format, parseISO, startOfWeek, startOfMonth } from "date-fns";
import { Download, Clock3 } from "lucide-react";
import { date, shift, type Entry } from "./model";
import {
  agenda,
  alerts,
  block,
  calendarFile,
  fmtDay,
  occurs,
  overlaps,
  weekDays,
  workload,
} from "./planning";

export function Reminders({
  entries,
  now,
  zone,
  user,
  edit,
}: {
  entries: Entry[];
  now: Date;
  zone: string;
  user: string;
  edit: (e: Entry) => void;
}) {
  const key = "dayvale-alerts-" + user;
  const [state, set] = useState<Record<string, number>>(() =>
    JSON.parse(localStorage.getItem(key) || "{}"),
  );
  const change = (id: string, value: number) => {
    const next = {
      ...Object.fromEntries(
        Object.entries(state).filter(
          ([k]) =>
            (k.split("/")[1] ?? "") >=
            shift(new Date().toISOString().slice(0, 10), -3),
        ),
      ),
      [id]: value,
    };
    set(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return (
    <>
      {alerts(entries, now, zone, state).map(({ key, e, d }) => (
        <div className="notice" role="status" key={key}>
          <button onClick={() => edit(e)}>
            <Clock3 size={17} />
            {e.title} · {fmtDay(d)} {e.time}
          </button>
          <button onClick={() => change(key, Date.now() + 5 * 60000)}>
            Snooze 5 min
          </button>
          <button onClick={() => change(key, 0)}>Dismiss</button>
        </div>
      ))}
    </>
  );
}

export function Schedule({
  entries,
  day,
  first,
  week,
  zone,
  cal,
  mode,
  pick,
  move,
  eventRow,
  taskRow,
  add,
}: {
  entries: Entry[];
  day: string;
  first: string;
  week: 0 | 1;
  zone: string;
  cal: string;
  mode: (m: string) => void;
  pick: (d: string) => void;
  move: (e: Entry, d: string) => Promise<void>;
  eventRow: (e: Entry) => ReactNode;
  taskRow: (e: Entry) => ReactNode;
  add: ReactNode;
}) {
  const [error, fail] = useState("");
  const start = date(
    startOfWeek(startOfMonth(parseISO(day)), { weekStartsOn: week }),
  );
  const days =
    cal === "Day"
      ? [day]
      : cal === "Week"
        ? weekDays(first)
        : Array.from({ length: 42 }, (_, i) => shift(start, i));
  const exportDays =
    cal === "Month"
      ? days.filter((d) => d.slice(0, 7) === day.slice(0, 7))
      : days;
  const load = weekDays(first).map((d) => ({ d, n: workload(entries, d) }));
  const max = Math.max(1, ...load.map((x) => x.n));
  const plan = agenda(entries, day);
  const other = entries.filter(
    (e) => e.kind === "Task" && e.day === day && (!e.time || block(e) !== day),
  );
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([calendarFile(entries, exportDays, zone)], {
        type: "text/calendar;charset=utf-8",
      }),
    );
    link.download = "Dayvale-" + cal + "-" + exportDays[0] + ".ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  function drag(e: Entry, content: ReactNode) {
    return (
      <div
        key={e.id}
        draggable={!e.repeat || e.kind === "Task"}
        onDragStart={(ev) => ev.dataTransfer.setData("text/dayvale", e.id)}
      >
        {content}
      </div>
    );
  }
  return (
    <article>
      <div className="line scheduleHead">
        <div className="tabs">
          {["Month", "Week", "Day"].map((n) => (
            <button
              key={n}
              className={cal === n ? "selected" : ""}
              onClick={() => mode(n)}
            >
              {n}
            </button>
          ))}
        </div>
        <button onClick={download}>
          <Download size={16} />
          Export {cal.toLowerCase()} (.ics)
        </button>
      </div>
      {cal !== "Day" && (
        <div className="calendar">
          {days.slice(0, 7).map((d) => (
            <small key={d}>{format(parseISO(d), "EEE")}</small>
          ))}
          {days.map((d) => {
            const items = entries.filter((e) => e.day === d || occurs(e, d));
            return (
              <button
                key={d}
                aria-label={fmtDay(d) + " · " + items.length + " items"}
                data-day={d}
                className={
                  d === day
                    ? "chosen"
                    : day.slice(0, 7) === d.slice(0, 7)
                      ? ""
                      : "dim"
                }
                onClick={() => pick(d)}
                onDragOver={(ev) => ev.preventDefault()}
                onDrop={async (ev) => {
                  ev.preventDefault();
                  fail("");
                  const id = ev.dataTransfer.getData("text/dayvale");
                  const item = entries.find((e) => e.id === id);
                  if (!item || (item.kind === "Event" && item.repeat)) return;
                  try {
                    await move(item, d);
                    pick(d);
                  } catch (e) {
                    fail(String(e));
                  }
                }}
              >
                {Number(d.slice(-2))}
                {items[0] && (
                  <small>
                    {items.length} · {items[0].title}
                  </small>
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="line">
        <h3>Week workload</h3>
        <small>{load.reduce((n, x) => n + x.n, 0)} min planned</small>
      </div>
      <div className="load">
        {load.map(({ d, n }) => (
          <button
            key={d}
            onClick={() => pick(d)}
            aria-label={fmtDay(d) + " · " + n + " minutes"}
            className={d === day ? "selected" : ""}
          >
            <small>{format(parseISO(d), "EEE")}</small>
            <span>
              <i style={{ width: (n / max) * 100 + "%" }} />
            </span>
            {n}
          </button>
        ))}
      </div>
      <small>
        Minutes in events and open tasks · Untimed tasks use estimates. Timed
        entries default to 30 min.
      </small>
      <hr />
      <h2>{fmtDay(day)}</h2>
      <p>
        {zone}
        {cal !== "Day" &&
          " · Drag an entry below to a date above. Edit recurring events as a series."}
      </p>
      {error && <p role="alert">{error}</p>}
      {plan.map((e) =>
        drag(
          e,
          <>
            {eventRow(e)}
            {overlaps(e, entries, day).length > 0 && (
              <small className="warning">
                Overlaps{" "}
                {overlaps(e, entries, day)
                  .map((t) => t.title)
                  .join(", ")}
              </small>
            )}
          </>,
        ),
      )}
      {other.map((e) => drag(e, taskRow(e)))}
      {add}
    </article>
  );
}
