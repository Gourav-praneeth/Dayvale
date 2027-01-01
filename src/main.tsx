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
  Clock3,
  Flame,
  Smile,
  Frown,
  Meh,
  SmilePlus,
  Annoyed,
  Star,
  GripVertical,
} from "lucide-react";
import {
  format,
  parseISO,
  startOfWeek,
  startOfMonth,
  addMonths,
  addMinutes,
} from "date-fns";
import { motion } from "motion/react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { Scene } from "./Scene";
import { Modal } from "./ui";
import { Editor, feelings } from "./Editor";
import { cacheKey, cloud, Planner, rpc } from "./store";
import {
  date,
  shift,
  kinds,
  validate,
  defaults,
  fresh,
  percent,
  habit,
  legacy,
  nextTask,
  type Entry,
  type Kind,
  type Widget,
  type Row,
} from "./model";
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
const profileId = (id: string) => (id === "local" ? "local-profile" : id);
function Root() {
  const [user, userSet] = useState(cloud ? "" : "local"),
    [error, err] = useState("");
  useEffect(() => {
    if (!cloud) return;
    let cancelled = false;
    const restore = async () => {
      const cached = localStorage.getItem(cacheKey);
      if (!navigator.onLine && cached) {
        userSet(cached);
        return;
      }
      try {
        const { data, error } = await cloud!.getSession();
        if (cancelled) return;
        if (error) throw Error(error.message || "Unable to check session.");
        if (!data?.user) localStorage.removeItem(cacheKey);
        userSet(data?.user?.id || "guest");
      } catch (e) {
        if (!cancelled) {
          err(String(e));
          userSet(navigator.onLine ? "guest" : cached || "guest");
        }
      }
    };
    const changed = (event: StorageEvent) => {
      if (event.key === cacheKey && event.newValue !== event.oldValue)
        void restore();
    };
    void restore();
    window.addEventListener("online", restore);
    window.addEventListener("storage", changed);
    return () => {
      cancelled = true;
      window.removeEventListener("online", restore);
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
            Sign in with the Google account approved for your private planner.
          </p>
          <button
            className="primary"
            onClick={async () => {
              try {
                const { error } = await cloud!.signIn.social({
                  provider: "google",
                  callbackURL: location.origin + "/",
                });
                if (error)
                  err(error.message || "Unable to start Google sign-in.");
              } catch (e) {
                err(String(e));
              }
            }}
          >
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
    [query, search] = useState(""),
    [cal, mode] = useState("Month"),
    [message, tell] = useState(""),
    [grants, permit] = useState<any[]>([]),
    [setup, setSetup] = useState(false);
  const localNow = profile.zone
    ? new Date(now.toLocaleString("en-US", { timeZone: profile.zone }))
    : now;
  const today = date(localNow),
    day = selected || today,
    hour = localNow.getHours(),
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
  const due = tasks
    .filter((t) => t.day === day)
    .sort(
      (a, b) =>
        Number(!!b.pin) - Number(!!a.pin) ||
        Number(!!a.done) - Number(!!b.done),
    );
  const priorities = due.slice(0, 3);

  const plan = [...events, ...tasks.filter((e) => e.time)]
    .filter((t) => (t.blockDay || t.day) === day)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const reflection = journal.find((e) => e.day === day);
  const conflict = (rows || []).filter((r) => r.conflict);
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
    await db.save(e, remove);
  };
  useEffect(() => {
    db.notify = () => setStatus(db.status);
    const sync = () => {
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
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("focus", sync);
      db.notify = () => {};
    };
  }, [db]);
  useEffect(() => {
    if (rows && ready && !setup) {
      setSetup(true);
      if (!rows.length && cloud) show("Settings");
    }
  }, [!!rows, ready]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => tell(""), 5500);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    const handler = (e: PromiseRejectionEvent) => {
      report(e.reason);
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
      search("");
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
  const toggle = async (t: Entry) => {
    await save({ ...t, done: !t.done });
    if (!t.done && !find(t)?.shared && !tasks.some((x) => x.source === t.id)) {
      const next = nextTask(t);
      if (next) await save(next);
    }
    if (!t.done && !profile.quiet) tell("Completed · " + t.title);
  };
  const nav = sections.map((s, i) => {
    const I = icons[i];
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
    <div key={t.id} className="row">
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
        {!!t.steps?.length && (
          <small>
            {t.steps.filter((s) => s.done).length}/{t.steps.length} steps
          </small>
        )}
      </button>
      {t.pin && <Star size={14} />}
      <small>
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
  const monthStart = date(
    startOfWeek(startOfMonth(parseISO(day)), { weekStartsOn: week }),
  );
  const scheduleDates = Array.from(
    { length: cal === "Month" ? 42 : cal === "Week" ? 7 : 1 },
    (_, i) =>
      shift(cal === "Month" ? monthStart : cal === "Week" ? first : day, i),
  );
  const filtered = tasks.filter(
    (t) =>
      (filter === "All" ||
        (filter === "Today" && t.day === today) ||
        (filter === "Upcoming" && t.day > today) ||
        (filter === "Unscheduled" && !t.day) ||
        (filter === "Done" && t.done)) &&
      (t.title + " " + (t.list || ""))
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const zoneLabel =
    profile.zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const reminder = [...events, ...tasks].find(
    (t) =>
      t.time &&
      (t.blockDay || t.day) === today &&
      !t.done &&
      Number(t.reminder) >= 0 &&
      format(localNow, "HH:mm") >=
        format(
          addMinutes(parseISO(today + "T" + t.time), -Number(t.reminder)),
          "HH:mm",
        ) &&
      format(localNow, "HH:mm") <= t.time!,
  );
  const body: Record<string, ReactNode> = {
    Today: (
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
    ),
    Tasks: (
      <article>
        <input
          placeholder="Search tasks or lists"
          value={query}
          onChange={(ev) => search(ev.target.value)}
        />
        <div className="tabs">
          {["All", "Today", "Upcoming", "Unscheduled", "Done"].map((n) => (
            <button
              key={n}
              className={n === filter ? "selected" : ""}
              onClick={() => filterBy(n)}
            >
              {n}
            </button>
          ))}
        </div>
        {filtered.length ? filtered.map(taskRow) : empty("Task", "Add a task")}
      </article>
    ),
    Calendar: (
      <article>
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
        {cal !== "Day" && (
          <div className="calendar">
            {scheduleDates.slice(0, 7).map((d) => (
              <small key={d}>{fmt(d, "EEE")}</small>
            ))}
            {scheduleDates.map((d) => {
              const items = [...tasks, ...events].filter(
                (t) => t.day === d || t.blockDay === d,
              );
              return (
                <button
                  key={d}
                  className={
                    (d === day ? "chosen " : "") +
                    (day.slice(0, 7) === d.slice(0, 7) ? "" : "dim")
                  }
                  onClick={() => pick(d)}
                >
                  {fmt(d, "d")}
                  {items.length > 0 && (
                    <small>
                      {items.length} · {items[0].title}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <h2>{fmt(day, "EEEE, MMM d")}</h2>
        {plan.map(eventRow)}
        {due
          .filter((t) => !t.time || (t.blockDay && t.blockDay !== day))
          .map(taskRow)}
        {empty("Event", "Add event")}
      </article>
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
  const importFile = async (f: File) => {
    const raw = await f.text(),
      x = JSON.parse(raw);
    const items: Entry[] = x.dayvale === 1 ? x.entries : legacy(x);
    items.forEach(validate);
    if (
      !Array.isArray(items) ||
      items.some(
        (e) =>
          !e ||
          !/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(e.id) ||
          !kinds.includes(e.kind as any) ||
          typeof e.title !== "string" ||
          typeof e.day !== "string" ||
          typeof e.id !== "string",
      )
    )
      throw Error("Invalid backup");
    const bytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(raw),
    );
    const token = Array.from(new Uint8Array(bytes), (v) =>
      v.toString(16).padStart(2, "0"),
    )
      .join("")
      .slice(0, 20);
    if (x.dayvale !== 1)
      items.forEach((e, i) => {
        e.id =
          token.slice(0, 8) +
          "-" +
          token.slice(8, 12) +
          "-4" +
          token.slice(13, 16) +
          "-8" +
          token.slice(17) +
          "-" +
          i.toString(16).padStart(12, "0");
      });
    if (
      confirm(
        "Import privately? " +
          kinds
            .map((k) => k + " × " + items.filter((e) => e.kind === k).length)
            .join(", ") +
          ". Existing IDs will be skipped.",
      )
    )
      await replace(items);
  };
  const exportFile = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify({
            dayvale: 1,
            entries: own.filter((e) => e.kind !== "Profile"),
          }),
        ],
        { type: "application/json" },
      ),
    );
    a.download = "Dayvale-" + today + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const reorder = (from: number, to: number) => {
    const w = [...layout];
    w.splice(to, 0, w.splice(from, 1)[0]);
    arrange(w);
  };
  const sharing = async (address?: string, permission?: string) => {
    if (!editing) return;
    try {
      if (find(editing)?.dirty) throw Error("Sync this item before sharing.");
      permit(
        await rpc(user, "share", { key: editing.id, address, permission }),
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
  const localStatus = conflict.length
    ? "Review needed"
    : !online && cloud
      ? "Offline"
      : pending && status === "Synced"
        ? "Saved on this device"
        : status;
  const display = profile.title || "there";
  const action = () => open(mainKind[screen] || "Task");
  const signout = async () => {
    await db.syncing;
    if (pending) return tell("Sync or resolve pending changes first.");
    if (!confirm("Clear local copies and sign out?")) return;
    if (cloud) {
      const { error } = await cloud.signOut();
      if (error) {
        tell(error.message || "Sign-out failed");
        return;
      }
    }
    localStorage.removeItem(cacheKey);
    await db.rows.clear();
    for (const k of Object.keys(localStorage))
      if (k.startsWith("draft-" + user + "-")) localStorage.removeItem(k);
    location.replace("/");
  };
  useEffect(() => {
    if (!editing || !rows || !cloud) return;
    if (!rows.some((r) => r.id === editing.id) && editing.id === lastShared) {
      edit(undefined);
      show("");
      tell("This shared item is no longer available.");
    }
  }, [rows]);
  const [lastShared, remember] = useState("");
  useEffect(() => {
    remember(editing && find(editing)?.shared ? editing.id : "");
  }, [editing]);
  if (!rows) return <p>Opening Dayvale…</p>;
  if (!ready)
    return (
      <div className="welcome">
        <article>
          <h2>Private planner</h2>
          <p>{status}</p>
          <button onClick={() => db.refresh()}>Retry</button>
          <button onClick={signout}>Sign out</button>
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
          <span>{display[0].toUpperCase()}</span>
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
                      ? countLabel(due.filter((t) => t.done).length, "task") +
                        " completed today"
                      : countLabel(
                          due.filter((t) => !t.done).length,
                          "open task",
                        ) +
                        " · " +
                        countLabel(
                          events.filter((e) => e.day === day).length,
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
                      {[...tasks, ...events].some((t) => t.day === d) && <i />}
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
          {reminder && (
            <button className="row" onClick={() => edit(reminder)}>
              <Clock3 /> {time(reminder.time)} · {reminder.title}
            </button>
          )}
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
            {localStatus} {pending ? " · " + pending + " pending" : ""}
          </p>
          {cloud && (
            <div className="line">
              <button onClick={() => db.refresh()}>Sync now</button>
              <button onClick={signout}>Sign out</button>
            </div>
          )}
          {conflict.map((r) => (
            <div key={r.id}>
              <h3>Review changes</h3>
              <p>
                Device · {r.data.title} {r.data.note}
              </p>
              <p>
                Cloud · {r.remote?.title || "Deleted"} {r.remote?.note}
              </p>
              <button
                onClick={async () => {
                  if (
                    confirm(
                      "Discard the device version and use the cloud copy?",
                    )
                  ) {
                    await db.rows.delete(r.id);
                    await db.refresh();
                  }
                }}
              >
                Use cloud
              </button>
              <button
                onClick={async () => {
                  if (r.data.kind === "Profile") {
                    if (!confirm("Keep the cloud settings?")) return;
                  } else
                    await db.save({
                      ...r.data,
                      id: crypto.randomUUID(),
                      title: r.data.title + " (copy)",
                    });
                  await db.rows.delete(r.id);
                  await db.refresh();
                }}
              >
                Keep private copy
              </button>
            </div>
          ))}
          <form
            onSubmit={async (ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              await save({
                ...profile,
                title: String(f.get("name")).trim(),
                week: Number(f.get("week")),
                zone: String(f.get("zone")),
                quiet: f.has("quiet"),
              });
              show("");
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
            <button className="primary">Save settings</button>
          </form>
          <hr />
          <h3>Planner data</h3>
          <p>
            {cloud
              ? "Export personal entries before changing devices."
              : "Saved only in this browser. Export regularly to keep a backup."}
          </p>
          <button onClick={exportFile}>Export personal entries</button>
          <label>
            Import Planner or Dayvale JSON
            <input
              type="file"
              accept=".json"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) void importFile(f);
              }}
            />
          </label>
          {!all.some((r) => r.data.kind !== "Profile") && (
            <button onClick={() => replace(sample())}>Load example week</button>
          )}
        </Modal>
      )}
      {editing && panel !== "Share" && (
        <Editor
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
              void sharing(String(f.get("email")), String(f.get("role")));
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
          {message}
        </motion.div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
