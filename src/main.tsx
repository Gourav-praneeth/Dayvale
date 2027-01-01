import type { Grant, Permission } from "./contracts/api";
import { createRoot } from "react-dom/client";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Sun,
  CalendarDays,
  CheckSquare,
  Target,
  BookOpen,
  Leaf,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
  Plus,
  SlidersHorizontal,
  Menu,
  ArrowUp,
  ArrowDown,
  Check,
  Minus,
  HardDrive,
  Cloud,
  ArrowUpRight,
  Flame,
  Smile,
  Frown,
  Meh,
  SmilePlus,
  Annoyed,
  Star,
  GripVertical,
} from "lucide-react";
import { format, parseISO, startOfWeek, addMonths } from "date-fns";
import { motion } from "motion/react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { Scene } from "./Scene";
import { SyncReview } from "./SyncReview";
import { Modal } from "./ui";
import { Editor, feelings } from "./Editor";
import { cacheKey, cloud, Planner, rpc } from "./store";
import {
  date,
  shift,
  defaults,
  fresh,
  percent,
  habit,
  nextTask,
  type Entry,
  type Kind,
  type Widget,
  type Row,
} from "./model";
import { TaskList, Review, type ReviewMode, type Batch } from "./Tasks";
import { Schedule, Reminders } from "./Schedule";
import {
  agenda,
  fmtDay,
  occurs,
  overdue,
  rescheduled,
  wallClock,
} from "./planning";
import { Recovery } from "./Recovery";
import { profileId, stableId } from "./backup";
import { sample } from "./demo";
const sections = [
  "Today",
  "Tasks",
  "Calendar",
  "Habits",
  "Goals",
  "Journal",
  "Shared",
  "Settings",
];
const icons = [
  Sun,
  CheckSquare,
  CalendarDays,
  Leaf,
  Target,
  BookOpen,
  Users,
  Settings,
];
const moods = [Frown, Annoyed, Meh, Smile, SmilePlus];
const fmt = (d: string, p: string) =>
  d ? format(parseISO(d), p) : "Unscheduled";
const time = (s?: string) =>
  s ? format(parseISO("2000-01-01T" + s), "h:mm a") : "All day";

async function startSignIn(report: (message: string) => void) {
  if (!cloud) return;
  try {
    const { error } = await cloud.signIn.social({
      provider: "google",
      callbackURL: location.origin + "/",
    });
    if (error) report(error.message || "Unable to start Google sign-in.");
  } catch (e) {
    report(String(e));
  }
}

function Root() {
  const [user, userSet] = useState(cloud ? "" : "local"),
    [error, err] = useState("");
  useEffect(() => {
    if (!cloud) return;
    let cancelled = false;
    let generation = 0;
    const restore = async () => {
      const request = ++generation;
      const cached = localStorage.getItem(cacheKey);
      if (!navigator.onLine && cached) {
        userSet(cached);
        return;
      }
      try {
        const { data, error } = await cloud!.getSession();
        if (cancelled || request !== generation) return;
        if (error) throw Error(error.message || "Unable to check session.");
        if (!data?.user) localStorage.removeItem(cacheKey);
        else localStorage.setItem(cacheKey, data.user.id);
        userSet(data?.user?.id || "guest");
      } catch (e) {
        if (!cancelled && request === generation) {
          err(String(e));
          userSet(navigator.onLine ? "guest" : cached || "guest");
        }
      }
    };
    const changed = (event: StorageEvent) => {
      if (event.key === cacheKey && event.newValue !== event.oldValue) {
        ++generation;
        userSet("guest");
        if (event.newValue && navigator.onLine) void restore();
      }
    };
    const reconnect = () => void restore();
    reconnect();
    window.addEventListener("online", reconnect);
    window.addEventListener("storage", changed);
    return () => {
      cancelled = true;
      window.removeEventListener("online", reconnect);
      window.removeEventListener("storage", changed);
    };
  }, []);
  if (!user) return <>Opening planner…</>;
  if (user === "guest")
    return (
      <div className="welcome">
        <Scene hour={9} />
        <article>
          <img src="/mark.svg" width="45" />
          <h1>Dayvale</h1>
          <p>
            {new URLSearchParams(location.search).has("switch")
              ? "Choose another approved Google account. Your previous planner stays separate on this device."
              : "Sign in with the Google account approved for your private planner."}
          </p>
          <button className="primary" onClick={() => startSignIn(err)}>
            Continue with Google
          </button>
          {error}
        </article>
      </div>
    );
  return <App key={user} user={user} />;
}
function App({ user }: { user: string }) {
  const db = useMemo(() => new Planner(user), [user]);
  const rows = useLiveQuery(() => db.rows.toArray(), [db]);
  const all = (rows || []).filter((r) => !r.removed),
    own = all.filter((r) => !r.role || r.role === "owner").map((r) => r.data);
  const profile =
    own.find((e) => e.kind === "Profile") ||
    ({
      ...fresh("Profile"),
      id: profileId(user),
      title: cloud ? "" : "Gourav",
    } as Entry);
  const [now, tick] = useState(new Date()),
    [screen, go] = useState("Today"),
    [selected, pick] = useState(""),
    [panel, show] = useState(""),
    [editing, edit] = useState<Entry>(),
    [status, setStatus] = useState(db.status),
    [online, network] = useState(navigator.onLine),
    [layout, arrange] = useState<Widget[]>(defaults),
    [filter, filterBy] = useState("All"),
    [review, setReview] = useState<ReviewMode>(),
    [cal, mode] = useState("Month"),
    [undo, setUndo] = useState<{
      before: Row[];
      after: Row[];
      label: string;
    }>(),
    [message, setMessage] = useState(""),
    [grants, permit] = useState<Grant[]>([]),
    [setup, setSetup] = useState(false);
  const zoneLabel =
    profile.zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clock = wallClock(now, zoneLabel),
    today = clock.day,
    day = selected || today,
    hour = Number(clock.time.slice(0, 2)),
    week = profile.week === 0 ? 0 : 1;
  const first = date(startOfWeek(parseISO(day), { weekStartsOn: week }));
  const find = (e: Entry) => all.find((r) => r.id === e.id);
  const entries = (kind: Kind) =>
    own
      .filter((e) => e.kind === kind)
      .sort((a, b) => a.title.localeCompare(b.title));
  const tasks = entries("Task"),
    goals = entries("Goal"),
    habits = entries("Habit"),
    journal = entries("Journal"),
    events = entries("Event");
  const names = profile.priorityNames || [
    "Low",
    "Normal",
    "Important",
    "High",
    "Urgent",
  ];
  const due = tasks
    .filter((t) => t.day === day)
    .sort(
      (a, b) =>
        Number(!!b.pin) - Number(!!a.pin) ||
        Number(!!a.done) - Number(!!b.done) ||
        (b.priority || 0) - (a.priority || 0),
    );
  const priorities = due.slice(0, 3);

  const schedule = [...events, ...tasks];
  const plan = agenda(schedule, day);
  const late = tasks
    .filter((t) => overdue(t, today))
    .sort((a, b) => a.day.localeCompare(b.day));
  const ahead = tasks
    .filter((t) => !t.done && t.day > day)
    .sort((a, b) => a.day.localeCompare(b.day));
  const tomorrow = shift(day, 1);
  const finished = due.filter((t) => t.done).length;
  const reflection = journal.find((e) => e.day === day);
  const issues = (rows || []).filter((r) => r.conflict || r.blocked);
  const pending = rows?.filter((r) => r.dirty).length || 0;
  const [connected, connect] = useState(!cloud);
  useEffect(() => {
    if (status === "Synced") connect(true);
  }, [status]);
  const ready = connected || !!rows?.length || status === "Synced";
  const widgets = profile.layout || defaults;
  const milestones = [
    ...habits.flatMap((e) =>
      [1, 7, 30, 100]
        .filter(
          (n) => Object.values(e.logs || {}).filter((v) => v > 0).length >= n,
        )
        .map(
          (n) =>
            e.title + " · " + (n === 1 ? "First check-in" : n + " active days"),
        ),
    ),
    ...goals
      .filter((e) => percent(e) === 100)
      .map((e) => e.title + " · Goal reached"),
  ];
  const tell = (text: string) => {
    setUndo(undefined);
    setMessage(text);
  };
  const localEdit = async (before: Row[], after: Row[], label: string) => {
    await db.localChange(before, after);
    setUndo({ before, after, label });
    setMessage(label);
  };
  const report = (e: unknown) => tell(String(e));
  const save = async (e: Entry, remove = false) => {
    if (
      e.kind === "Task" &&
      e.pin &&
      !remove &&
      tasks.filter((t) => t.day === e.day && t.pin && t.id !== e.id).length >= 3
    )
      throw Error("Unpin one of the three priorities first.");
    if (
      e.kind === "Journal" &&
      !remove &&
      journal.some((t) => t.day === e.day && t.id !== e.id)
    )
      throw Error("Open the existing reflection for this day.");
    const old = find(e);
    if (!cloud) {
      if (remove) {
        if (!old) throw Error("Entry unavailable.");
        return localEdit(
          [old],
          [
            {
              id: old.id,
              data: old.data,
              version: 0,
              removed: true,
              deletedAt: Date.now(),
            },
          ],
          "Moved to Trash",
        );
      }
      const result = { id: e.id, data: e, version: 0 };
      if (e.kind === "Task" && e.list && e.color) {
        const peers = all.filter(
          (r) =>
            r.id !== e.id &&
            r.data.kind === "Task" &&
            r.data.list === e.list &&
            r.data.color !== e.color,
        );
        if (peers.length)
          return localEdit(
            [...(old ? [old] : []), ...peers],
            [
              result,
              ...peers.map((r) => ({
                ...r,
                data: { ...r.data, color: e.color },
              })),
            ],
            "Updated list · " + e.list,
          );
      }
      if (
        old &&
        (old.data.day !== e.day ||
          old.data.time !== e.time ||
          old.data.end !== e.end ||
          old.data.blockDay !== e.blockDay)
      ) {
        return localEdit([old], [result], "Rescheduled · " + e.title);
      }
      await db.localChange(old ? [old] : [], [result]);
      return;
    }
    await db.save(e, remove);
  };
  useEffect(() => {
    db.paused = false;
    void db.cleanup();
    const cleanup = setInterval(() => void db.cleanup(), 3600000);
    db.notify = () => setStatus(db.status);
    const sync = () => {
      tick(new Date());
      network(navigator.onLine);
      void db.refresh();
    };
    sync();
    let active = Date.now();
    const activity = () => {
      active = Date.now();
    };
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    const interval = setInterval(() => {
      tick(new Date());
      if (cloud && !document.hidden && Date.now() - active < 120000) sync();
    }, 30000);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(interval);
      clearInterval(cleanup);
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("focus", sync);
      db.paused = true;
      db.notify = () => {};
    };
  }, [db]);
  useEffect(() => {
    if (rows && ready && !setup) {
      setSetup(true);
      if (!rows.length && cloud) show("Settings");
    }
  }, [rows, ready, setup]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => tell(""), undo ? 12000 : 5500);
    return () => clearTimeout(t);
  }, [message, undo]);
  useEffect(() => {
    const handler = (e: PromiseRejectionEvent) => {
      tell(String(e.reason));
      e.preventDefault();
    };
    window.addEventListener("unhandledrejection", handler);
    return () => window.removeEventListener("unhandledrejection", handler);
  }, []);
  const goto = (s: string) => {
    show("");
    if (s === "Settings") show(s);
    else {
      go(s);
      filterBy("All");

      window.scrollTo(0, 0);
    }
  };
  const open = (k: Kind, d = day) => {
    const item = k === "Journal" ? journal.find((e) => e.day === d) : undefined;
    edit(item || fresh(k, d));
  };
  const move = (n: number) =>
    pick(
      screen === "Calendar" && cal === "Month"
        ? date(addMonths(parseISO(day), n))
        : shift(day, n * (screen === "Calendar" && cal === "Week" ? 7 : 1)),
    );
  const successor = async (t: Entry) => {
    if (!t.repeat || find(t)?.shared || tasks.some((x) => x.source === t.id))
      return;
    const next = nextTask(t);
    if (!next) return;
    next.id = await stableId("repeat", t.id);
    return (await db.rows.get(next.id)) ? undefined : next;
  };
  const batch: Batch = async (items, action, d, blocks = false, pin) => {
    if (!items.length) return;
    const before: Row[] = [],
      after: Row[] = [];
    const stamp = new Date().toISOString();
    for (const t of items) {
      const old = find(t);
      if (!old || old.data !== t)
        throw Error("Selection changed. Review your tasks.");
      if (action === "duplicate") {
        const copy = {
          ...t,
          id: crypto.randomUUID(),
          title: t.title + " (copy)",
          source: undefined,
          done: false,
          completedAt: undefined,
          pin: false,
          steps: t.steps?.map((s) => ({ ...s, done: false })),
        };
        after.push({ id: copy.id, data: copy, version: 0 });
        continue;
      }
      before.push(old);
      if (action === "delete") {
        after.push({
          id: t.id,
          data: t,
          version: 0,
          removed: true,
          deletedAt: Date.now(),
        });
        continue;
      }
      let data: Entry;
      if (action === "complete") {
        data = { ...t, done: true, completedAt: stamp };
        const next = await successor(t);
        if (next) after.push({ id: next.id, data: next, version: 0 });
      } else if (action === "move" && d) data = rescheduled(t, d, blocks, pin);
      else data = { ...t, pin: action === "pin" };
      after.push({ id: t.id, data, version: 0 });
    }
    const label = {
      complete: "Completed",
      pin: "Pinned",
      unpin: "Unpinned",
      move: "Rescheduled",
      delete: "Moved to Trash",
      duplicate: "Duplicated",
    }[action];
    await localEdit(
      before,
      after,
      label +
        " · " +
        (items.length === 1 && items[0]
          ? items[0].title
          : items.length + " tasks"),
    );
  };
  const toggle = async (t: Entry) => {
    const old = find(t);
    if (!old) return;
    const completed = {
      ...t,
      done: !t.done,
      completedAt: t.done ? undefined : new Date().toISOString(),
    };
    if (!cloud) {
      if (!t.done) return batch([t], "complete");
      return localEdit(
        [old],
        [{ id: t.id, data: completed, version: 0 }],
        "Reopened · " + t.title,
      );
    }
    const next = t.done ? undefined : await successor(t);
    await db.save(completed, false, next);
    if (!t.done && !profile.quiet) tell("Completed · " + t.title);
  };
  const nav = sections.map((s, i) => {
    const I = icons[i] ?? Menu;
    return (
      <button
        aria-label={s}
        key={s}
        className={screen === s ? "active" : ""}
        onClick={() => goto(s)}
      >
        <I />
        {s}
        {s === "Tasks" && !!due.filter((t) => !t.done).length && (
          <small className="ml-auto">{due.filter((t) => !t.done).length}</small>
        )}
      </button>
    );
  });
  const taskRow = (t: Entry) => (
    <div key={t.id} className="row taskrow" data-color={t.color}>
      <button
        aria-label={(t.done ? "Reopen " : "Complete ") + t.title}
        className={"box " + (t.done ? "checked" : "")}
        onClick={() => toggle(t)}
      >
        {t.done && <Check />}
      </button>
      <button
        className={"grow " + (t.done ? "done" : "")}
        onClick={() => edit(t)}
      >
        {t.title}
        {screen === "Tasks" && (
          <small>
            {[
              t.list,
              t.priority ? names[t.priority - 1] : "",
              t.tags,
              t.minutes ? t.minutes + " min" : "",
              t.repeat,
              t.done
                ? t.completedAt
                  ? "Completed " +
                    fmtDay(wallClock(new Date(t.completedAt), zoneLabel).day)
                  : "Completion date unknown"
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        )}
        {!!t.steps?.length && (
          <small>
            {t.steps.filter((s) => s.done).length}/{t.steps.length} steps
          </small>
        )}
      </button>
      {t.pin && <Star size={14} />}
      <small className={overdue(t, today) ? "warning" : ""}>
        {screen === "Tasks" ? fmt(t.day, "MMM d") : t.list || time(t.time)}
      </small>
    </div>
  );
  const eventRow = (e: Entry) => (
    <button className="row event" key={e.id} onClick={() => edit(e)}>
      <small>{time(e.time)}</small>
      <span>
        {e.title}
        {e.end && <small>Until {time(e.end)}</small>}
        {e.repeat && <small>{e.repeat}</small>}
      </span>
    </button>
  );
  const goalRow = (e: Entry) => (
    <button className="goal" key={e.id} onClick={() => edit(e)}>
      {e.image && <img src={e.image} alt="" />}
      <div className="line">
        <span>{e.title}</span>
        <small>{percent(e)}%</small>
      </div>
      <progress max="100" value={percent(e)} />
    </button>
  );
  const habitRow = (e: Entry) => {
    const h = habit(e, day, week),
      value = e.logs?.[day] || 0;
    const log = async (n: number) => {
      const updated = {
        ...e,
        logs: { ...e.logs, [day]: Math.max(0, value + n) },
      };
      await save(updated);
      if (n > 0 && h.remaining === 1 && !profile.quiet)
        tell("Target reached · " + e.title);
    };
    return (
      <div key={e.id} className="row">
        <button className="grow" onClick={() => edit(e)}>
          {e.title}
          <small>
            {e.paused
              ? "Paused"
              : h.value +
                " / " +
                h.target +
                " " +
                (e.unit || "times") +
                " · " +
                (e.period || "Daily")}
            {h.streak > 0 && (
              <>
                {" "}
                · <Flame size={13} />
                {h.streak}
              </>
            )}
          </small>
        </button>
        {screen === "Habits" && (
          <div className="history">
            {Array.from({ length: 7 }, (_, i) => {
              const d = shift(day, i - 6);
              return (
                <button
                  key={d}
                  title={d + " · " + (e.logs?.[d] || 0)}
                  onClick={() => pick(d)}
                  className={e.logs?.[d] ? "hit" : ""}
                >
                  {fmt(d, "EEEEE")}
                </button>
              );
            })}
          </div>
        )}
        {!!value && (
          <button aria-label={"Decrease " + e.title} onClick={() => log(-1)}>
            <Minus />
          </button>
        )}
        <button
          aria-label={"Log " + e.title}
          disabled={e.paused || !h.eligible || day < e.day || day > today}
          className={"ring " + (!h.remaining ? "filled" : "")}
          style={
            {
              "--angle": Math.min(360, (360 * h.value) / h.target) + "deg",
            } as React.CSSProperties
          }
          onClick={() => log(1)}
        >
          {!h.remaining ? <Check /> : <Plus />}
        </button>
      </div>
    );
  };
  const empty = (k: Kind, label: string) => (
    <button className="empty" onClick={() => open(k)}>
      <Plus />
      {label}
    </button>
  );
  const journalCard = (
    <>
      <p>
        {reflection
          ? "Mood · " + (feelings[reflection.mood ?? -1] || "Unrated")
          : hour < 12
            ? "How are you feeling this morning?"
            : "How are you feeling today?"}
      </p>
      <div className="moods">
        {moods.map((I, i) => (
          <button
            key={i}
            title={feelings[i]}
            aria-label={feelings[i]}
            className={reflection?.mood === i ? "selected" : ""}
            onClick={() =>
              edit({ ...(reflection || fresh("Journal", day)), mood: i })
            }
          >
            <I />
            {feelings[i]}
          </button>
        ))}
      </div>
      <button className="link" onClick={() => open("Journal")}>
        {reflection ? "Read reflection" : "Write a reflection"} <ArrowUpRight />
      </button>
    </>
  );
  const cards: Record<string, [Kind, string, ReactNode]> = {
    Priorities: [
      "Task",
      "Tasks",
      priorities.length ? (
        <>
          {priorities.map(taskRow)}
          <button className="link" onClick={() => open("Task")}>
            <Plus /> Add task
          </button>
        </>
      ) : (
        empty("Task", "Add your first priority")
      ),
    ],
    Schedule: [
      "Event",
      "Calendar",
      plan.length
        ? plan.slice(0, 4).map(eventRow)
        : empty("Event", "Schedule an event"),
    ],
    Habits: [
      "Habit",
      "Habits",
      habits.some((e) => !e.paused && e.day <= day)
        ? habits
            .filter((e) => !e.paused && e.day <= day)
            .slice(0, 4)
            .map(habitRow)
        : empty("Habit", "Choose a daily habit"),
    ],
    Goals: [
      "Goal",
      "Goals",
      goals.length
        ? goals.slice(0, 3).map(goalRow)
        : empty("Goal", "Set a goal"),
    ],
    Reflection: ["Journal", "Journal", journalCard],
  };
  const body: Record<string, ReactNode> = {
    Today: (
      <>
        <section className="dayplan" aria-label="Daily planning">
          <div className="planprogress">
            <strong>
              {due.length
                ? Math.round((100 * finished) / due.length) + "% complete"
                : "No tasks due"}
            </strong>
            <progress max={due.length || 1} value={finished} />
            <small>
              {finished} of {due.length} tasks
            </small>
          </div>
          {!cloud && (
            <div className="routines">
              {(
                ["Plan day", "Evening review", "Weekly review"] as ReviewMode[]
              ).map((name) => (
                <button key={name} onClick={() => setReview(name)}>
                  {name}
                </button>
              ))}
            </div>
          )}
        </section>
        <div className="cards">
          {widgets.map(({ name, wide, hidden }) => {
            if (hidden || !cards[name]) return null;
            const [kind, target, content] = cards[name];
            return (
              <article key={name} className={wide ? "wide" : ""}>
                <header>
                  <button onClick={() => goto(target)}>
                    <h2>{name}</h2>
                    <ChevronRight />
                  </button>
                  {name === "Priorities" && (
                    <small>
                      {priorities.filter((e) => e.done).length} of{" "}
                      {priorities.length} done
                    </small>
                  )}
                  <button
                    className="ml-auto"
                    aria-label={"Add " + kind}
                    onClick={() => open(kind)}
                  >
                    <Plus />
                  </button>
                </header>
                {content}
              </article>
            );
          })}
          {widgets.every((w) => w.hidden) && (
            <p>Use Edit layout to restore widgets.</p>
          )}
        </div>
        <article className="outlook">
          <button
            onClick={() => {
              goto("Tasks");
              filterBy("Overdue");
            }}
          >
            <strong>Overdue · {late.length}</strong>
            <small>
              {late[0]
                ? fmtDay(late[0].day) + " · " + late[0].title
                : "All caught up"}
            </small>
          </button>
          <button
            onClick={() => {
              pick(tomorrow);
              goto("Calendar");
              mode("Day");
            }}
          >
            <strong>
              Tomorrow ·{" "}
              {
                schedule.filter(
                  (e) => !e.done && (e.day === tomorrow || occurs(e, tomorrow)),
                ).length
              }
            </strong>
            <small>
              {agenda(schedule, tomorrow).find((e) => !e.done)?.title ||
                tasks.find((t) => !t.done && t.day === tomorrow)?.title ||
                "Nothing scheduled"}
            </small>
          </button>
          <button
            onClick={() => {
              goto("Tasks");
              filterBy("Upcoming");
            }}
          >
            <strong>Upcoming deadlines</strong>
            <small>
              {ahead
                .slice(0, 3)
                .map((t) => fmtDay(t.day) + " · " + t.title)
                .join(" / ") || "No upcoming tasks"}
            </small>
          </button>
        </article>
      </>
    ),
    Tasks: (
      <TaskList
        names={names}
        capture={() => open("Task", "")}
        key={filter}
        tasks={tasks}
        today={today}
        initial={filter}
        row={taskRow}
        batch={batch}
        local={!cloud}
      />
    ),
    Calendar: (
      <Schedule
        entries={schedule}
        week={week}
        first={first}
        day={day}
        cal={cal}
        mode={mode}
        pick={pick}
        zone={zoneLabel}
        eventRow={eventRow}
        taskRow={taskRow}
        add={empty("Event", "Add event")}
        move={async (e, d) => {
          if (e.kind === "Event") await save({ ...e, day: d });
          else if (e.time) await save({ ...e, blockDay: d });
          else await save({ ...e, day: d });
        }}
      />
    ),
    Goals: (
      <article>
        {goals.map(goalRow)}
        {empty("Goal", "Add goal")}
      </article>
    ),
    Habits: (
      <article>
        {habits.map(habitRow)}
        {empty("Habit", "Add habit")}
        {!!milestones.length && (
          <>
            <hr />
            <h2>Achievements</h2>
            {milestones.map((m, i) => (
              <div className="row" key={i}>
                <Star />
                {m}
              </div>
            ))}
          </>
        )}
      </article>
    ),
    Journal: (
      <article>
        {journalCard}
        <h2>Year in moods · {day.slice(0, 4)}</h2>
        <div className="year">
          {Array.from({ length: 366 }, (_, i) =>
            shift(day.slice(0, 4) + "-01-01", i),
          )
            .filter((d) => d.startsWith(day.slice(0, 4)))
            .map((d) => {
              const m = journal.find((e) => e.day === d)?.mood ?? -1;
              return (
                <button
                  key={d}
                  className={"mood" + m}
                  aria-label={d + " " + (feelings[m] || "No mood")}
                  title={d + " · " + (feelings[m] || "No mood")}
                  onClick={() => open("Journal", d)}
                />
              );
            })}
        </div>
        <h2>Journal entries</h2>
        {[...journal]
          .sort((a, b) => b.day.localeCompare(a.day))
          .map((e) => (
            <button className="row" key={e.id} onClick={() => edit(e)}>
              {fmt(e.day, "MMM d, yyyy")} · {e.title}
              <small>{feelings[e.mood ?? -1]}</small>
            </button>
          ))}
      </article>
    ),
    Shared: (
      <article>
        <h2>Shared with me</h2>
        {all
          .filter((r) => r.shared && r.role !== "owner")
          .map((r) => (
            <button className="row" key={r.id} onClick={() => edit(r.data)}>
              {r.data.title}
              <small>
                {r.owner} · {r.role}
              </small>
            </button>
          ))}
        {!all.some((r) => r.shared && r.role !== "owner") && (
          <p>
            {cloud
              ? "No one has shared an entry with you yet."
              : "This planner is saved on this device. Sharing requires an invited Neon Auth account."}
          </p>
        )}
        <h2>Shared by me</h2>
        {all
          .filter((r) => r.shared && r.role === "owner")
          .map((r) => (
            <button className="row" key={r.id} onClick={() => edit(r.data)}>
              {r.data.title}
            </button>
          ))}
      </article>
    ),
  };
  const replace = async (items: Entry[]) => {
    await db.transaction("rw", db.rows, async () => {
      for (const e of items)
        if (!(await db.rows.get(e.id)))
          await db.rows.add({
            id: e.id,
            data: e,
            version: 0,
            dirty: cloud ? crypto.randomUUID() : undefined,
          });
    });
    void db.refresh();
    show("");
    tell("Planner saved");
  };
  const reorder = (from: number, to: number) => {
    const w = [...layout];
    const [moved] = w.splice(from, 1);
    if (!moved) return;
    w.splice(to, 0, moved);
    arrange(w);
  };
  const sharing = async (address?: string, permission?: Permission) => {
    if (!editing) return;
    try {
      if (find(editing)?.dirty) throw Error("Sync this item before sharing.");
      permit(
        await rpc(
          user,
          "share",
          address && permission
            ? { key: editing.id, address, permission }
            : { key: editing.id },
        ),
      );
      show("Share");
      await db.syncing;
      await db.refresh();
    } catch (e) {
      report(e);
    }
  };
  const countLabel = (n: number, unit: string) =>
    n + " " + unit + (n === 1 ? "" : "s");
  const mainKind: Record<string, Kind> = {
    Tasks: "Task",
    Calendar: "Event",
    Goals: "Goal",
    Habits: "Habit",
    Journal: "Journal",
  };
  const localStatus =
    status === "Sign in again"
      ? status
      : issues.length
        ? "Review needed"
        : !online && cloud
          ? "Offline"
          : pending && status === "Synced"
            ? "Saved on this device"
            : status;
  const display = profile.title || "there";
  const action = () => open(mainKind[screen] || "Task");
  useEffect(() => {
    function capture(ev: KeyboardEvent) {
      if (
        (ev.metaKey || ev.ctrlKey) &&
        ev.key.toLowerCase() === "k" &&
        !panel &&
        !editing &&
        !review
      ) {
        ev.preventDefault();
        edit(fresh("Task", day));
      }
    }
    window.addEventListener("keydown", capture);
    return () => window.removeEventListener("keydown", capture);
  }, [panel, editing, review, day]);
  const [accountError, setAccountError] = useState("");
  const signout = async (clear = false, switchAccount = false) => {
    if (
      !cloud ||
      !confirm(
        clear
          ? "Clear saved planner copies on this device and sign out? Pending changes and drafts must be saved first."
          : switchAccount
            ? "Switch Google accounts? This account’s copies and pending edits stay on this device."
            : "Sign out and keep this account’s data on this device? Sign back in with the same account to resume pending work.",
      )
    )
      return;
    db.paused = true;
    try {
      await db.syncing;
      if (clear) await navigator.locks.request(db.name, () => db.clearCopies());
      const { error } = await cloud.signOut();
      if (error) throw Error(error.message || "Sign-out failed");
      localStorage.removeItem(cacheKey);
      location.replace(switchAccount ? "/?switch=1" : "/");
    } catch (e) {
      db.paused = false;
      setAccountError(String(e));
    }
  };
  const accountActions = (
    <div className="sync-actions">
      <button onClick={() => db.refresh()}>Sync now</button>
      {status === "Sign in again" && (
        <button onClick={() => startSignIn(setAccountError)}>
          Sign in again
        </button>
      )}
      <button onClick={() => signout()}>Sign out</button>
      <button onClick={() => signout(false, true)}>Switch account</button>
      <button onClick={() => signout(true)}>Clear device and sign out</button>
      <p>
        Offline copies, including shared items, remain on this device until
        cleared. Reconnect to check access. Sign back in with the same account
        to resume pending changes.
      </p>
      {accountError && <p role="alert">{accountError}</p>}
    </div>
  );
  const [lastShared, remember] = useState("");
  useEffect(() => {
    if (!editing || !rows || !cloud) return;
    if (!rows.some((r) => r.id === editing.id) && editing.id === lastShared) {
      edit(undefined);
      show("");
      tell("This shared item is no longer available.");
    }
  }, [rows, editing, lastShared]);
  useEffect(() => {
    remember(
      editing && rows?.some((r) => r.id === editing.id && r.shared)
        ? editing.id
        : "",
    );
  }, [editing, rows]);
  if (!rows) return <p>Opening Dayvale…</p>;
  if (!ready)
    return (
      <div className="welcome">
        <article>
          <h2>Private planner</h2>
          <p>{status}</p>
          {accountActions}
        </article>
      </div>
    );
  return (
    <>
      <aside>
        <div className="brand">
          <img src="/mark.svg" width="36" /> Dayvale
        </div>
        <nav>
          {nav.slice(0, 6)}
          <hr />
          {nav.slice(6)}
        </nav>
        <button className="account" onClick={() => show("Settings")}>
          <span>{display.charAt(0).toUpperCase()}</span>
          <div>
            {display}
            <small>{cloud ? "Personal planner" : "Local planner"}</small>
          </div>
        </button>
      </aside>
      <main className={screen === "Today" ? "home" : ""}>
        {screen === "Today" && <Scene hour={hour} />}
        <div className="canvas">
          <div className="toolbar">
            <button
              className="mobile"
              aria-label="Menu"
              onClick={() => show("Menu")}
            >
              <Menu />
            </button>
            <div className="date">
              <button aria-label="Previous" onClick={() => move(-1)}>
                <ChevronLeft />
              </button>
              <button
                className="day"
                onClick={() => pick("")}
                title="Return to today"
              >
                {fmt(day, "EEE, MMM d, yyyy")}
              </button>
              <button aria-label="Next" onClick={() => move(1)}>
                <ChevronRight />
              </button>
            </div>
            <button
              aria-label="Storage and sync"
              className="status"
              onClick={() => show("Settings")}
              title={localStatus}
            >
              {cloud ? <Cloud /> : <HardDrive />}
              <span>{localStatus}</span>
            </button>
            {screen !== "Today" && screen !== "Tasks" && (
              <button
                className="capture"
                title="Quick capture (⌘/Ctrl K)"
                aria-label="Quick capture"
                onClick={() => open("Task")}
              >
                <CheckSquare size={18} />
              </button>
            )}
            <button
              className="primary"
              aria-label={
                screen === "Today"
                  ? "Quick add"
                  : "Add " + (mainKind[screen] || "task").toLowerCase()
              }
              onClick={action}
            >
              <Plus />
              <span>
                {screen === "Today"
                  ? "Quick add"
                  : "Add " + (mainKind[screen] || "task").toLowerCase()}
              </span>
            </button>
          </div>
          {screen === "Today" ? (
            <>
              <div className="greeting">
                <h1>
                  Good{" "}
                  {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"},
                  <br />
                  <em>{display}</em>
                </h1>
                <p>
                  {day !== today
                    ? fmt(day, "EEEE, MMMM d")
                    : hour >= 17
                      ? countLabel(
                          tasks.filter(
                            (t) =>
                              t.done &&
                              t.completedAt &&
                              wallClock(new Date(t.completedAt), zoneLabel)
                                .day === today,
                          ).length,
                          "task",
                        ) + " completed today"
                      : countLabel(
                          due.filter((t) => !t.done).length,
                          "open task",
                        ) +
                        " · " +
                        countLabel(
                          events.filter((e) => occurs(e, day)).length,
                          "event",
                        ) +
                        " today"}
                </p>
              </div>
              <div className="week">
                {Array.from({ length: 7 }, (_, i) => shift(first, i)).map(
                  (d) => (
                    <button
                      key={d}
                      onClick={() => pick(d)}
                      className={d === day ? "chosen" : ""}
                    >
                      <span>{fmt(d, "EEE")}</span>
                      <b>{fmt(d, "d")}</b>
                      {schedule.some((t) => t.day === d || occurs(t, d)) && (
                        <i />
                      )}
                    </button>
                  ),
                )}
              </div>
              <div className="line heading">
                <h2>{day === today ? "Today" : fmt(day, "EEEE")}</h2>
                <button
                  onClick={() => {
                    arrange(widgets);
                    show("Layout");
                  }}
                >
                  <SlidersHorizontal /> Edit layout
                </button>
              </div>
            </>
          ) : (
            <h1 className="pageTitle">{screen}</h1>
          )}
          <Reminders
            entries={schedule}
            now={now}
            zone={zoneLabel}
            user={user}
            edit={edit}
          />
          {body[screen]}
        </div>
      </main>
      <footer>
        {nav[0]}
        {nav[1]}
        <button onClick={action}>
          <Plus />
          Add
        </button>
        {nav[2]}
        <button onClick={() => show("Menu")}>
          <Menu />
          More
        </button>
      </footer>
      {review && (
        <Review
          mode={review}
          tasks={tasks}
          day={day}
          first={first}
          zone={zoneLabel}
          week={week}
          today={today}
          habits={habits}
          goals={goals}
          close={() => setReview(undefined)}
          batch={batch}
          reflect={() => {
            setReview(undefined);
            open("Journal");
          }}
          create={(goal) => {
            setReview(undefined);
            edit({ ...fresh("Task", shift(first, 7)), goalId: goal.id });
          }}
        />
      )}
      {panel === "Menu" && (
        <Modal title="Dayvale" close={() => show("")}>
          <nav>{nav}</nav>
        </Modal>
      )}
      {panel === "Layout" && (
        <Modal title="Edit layout" close={() => show("")}>
          {layout.map((w, i) => (
            <div
              className="row"
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData("text/plain", String(i))
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) =>
                reorder(Number(e.dataTransfer.getData("text/plain")), i)
              }
              key={w.name}
            >
              <GripVertical />
              <b className="grow">{w.name}</b>
              <button
                aria-label="Move up"
                disabled={!i}
                onClick={() => reorder(i, i - 1)}
              >
                <ArrowUp />
              </button>
              <button
                aria-label="Move down"
                disabled={i === layout.length - 1}
                onClick={() => reorder(i, i + 1)}
              >
                <ArrowDown />
              </button>
              <button
                onClick={() =>
                  arrange(
                    layout.map((v) => (v === w ? { ...v, wide: !w.wide } : v)),
                  )
                }
              >
                {w.wide ? "Wide" : "Compact"}
              </button>
              <button
                onClick={() =>
                  arrange(
                    layout.map((v) =>
                      v === w ? { ...v, hidden: !w.hidden } : v,
                    ),
                  )
                }
              >
                {w.hidden ? "Show" : "Hide"}
              </button>
            </div>
          ))}
          <button
            className="primary"
            onClick={async () => {
              await save({ ...profile, layout });
              show("");
            }}
          >
            Save layout
          </button>
        </Modal>
      )}
      {panel === "Settings" && (
        <Modal title="Planner settings" close={() => show("")}>
          <p>
            {cloud ? "Account workspace" : "Local workspace"} · {localStatus}{" "}
            {pending ? " · " + pending + " pending" : ""}
          </p>
          {cloud && (
            <>
              <p>
                Last successful refresh ·{" "}
                {db.lastSync ? new Date(db.lastSync).toLocaleString() : "Never"}
              </p>
              {status !== localStatus && status !== "Synced" && (
                <p role="status">{status}</p>
              )}
              {accountActions}
              {issues.map((r) => (
                <SyncReview
                  key={r.id}
                  db={db}
                  row={r}
                  edit={() => {
                    show("");
                    edit(r.data);
                  }}
                />
              ))}
            </>
          )}
          <form
            onSubmit={async (ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              try {
                await save({
                  ...profile,
                  title: String(f.get("name")).trim(),
                  week: Number(f.get("week")),
                  zone: String(f.get("zone")),
                  quiet: f.has("quiet"),
                  priorityNames: names.map(
                    (n, i) => String(f.get("p" + i)).trim() || n,
                  ),
                });
                show("");
              } catch (e) {
                setAccountError(String(e));
              }
            }}
          >
            <label>
              Display name
              <input
                name="name"
                required
                defaultValue={profile.title}
                maxLength={36}
              />
            </label>
            <label>
              Time zone
              <select name="zone" defaultValue={zoneLabel}>
                {[
                  ...new Set([
                    zoneLabel,
                    "UTC",
                    ...Intl.supportedValuesOf("timeZone"),
                  ]),
                ].map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            <label>
              Week starts
              <select name="week" defaultValue={week}>
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
              </select>
            </label>
            <label className="flex">
              <input
                type="checkbox"
                name="quiet"
                defaultChecked={profile.quiet}
              />
              Quiet mode
            </label>
            <details className="levels">
              <summary>Priority labels</summary>
              {names.map((name, i) => (
                <label key={i}>
                  P{i + 1}
                  {i === 4 ? " · Highest" : ""}
                  <input maxLength={24} name={"p" + i} defaultValue={name} />
                </label>
              ))}
            </details>
            <button className="primary">Save settings</button>
          </form>
          <hr />
          {rows && (
            <Recovery
              db={db}
              rows={rows}
              profile={profile}
              close={(message) => {
                show("");
                tell(message);
              }}
            />
          )}
          {!all.some((r) => r.data.kind !== "Profile") && (
            <button onClick={() => replace(sample())}>Load example week</button>
          )}
        </Modal>
      )}
      {editing && panel !== "Share" && (
        <Editor
          names={names}
          schedule={schedule}
          goals={goals}
          initial={editing}
          row={find(editing)}
          close={() => edit(undefined)}
          account={user}
          save={save}
          share={() => sharing()}
          online={online}
        />
      )}
      {panel === "Share" && editing && (
        <Modal title="Share entry" close={() => show("")}>
          <p>
            {editing.title} · Includes all notes, images, subtasks and history
            in this entry.
          </p>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              void sharing(
                String(f.get("email")),
                f.get("role") === "edit" ? "edit" : "view",
              );
            }}
          >
            <input
              type="email"
              name="email"
              required
              placeholder="Member email"
            />
            <select name="role">
              <option value="view">Can view</option>
              <option value="edit">Can edit</option>
            </select>
            <button className="primary">Grant access</button>
          </form>
          {grants.map((g) => (
            <div className="row" key={g.email}>
              {g.email} · {g.role}
              <button onClick={() => sharing(g.email, "remove")}>Revoke</button>
            </div>
          ))}
        </Modal>
      )}
      {message && (
        <motion.div
          role="status"
          className="toast"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <span>{message}</span>
          {undo && (
            <button
              onClick={async () => {
                try {
                  await db.localChange(undo.after, undo.before);
                  tell("Undone");
                } catch (e) {
                  report(e);
                }
              }}
            >
              Undo
            </button>
          )}
        </motion.div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
