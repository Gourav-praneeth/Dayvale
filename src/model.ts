import {
  format,
  parseISO,
  addDays,
  addMonths,
  startOfMonth,
  startOfWeek,
  endOfWeek,
  endOfMonth,
  subWeeks,
  subMonths,
  eachDayOfInterval,
} from "date-fns";
export const date = (d = new Date()) => format(d, "yyyy-MM-dd");
export const shift = (d: string, n: number) => date(addDays(parseISO(d), n));
export const kinds = ["Task", "Event", "Habit", "Goal", "Journal"] as const;
export type Kind = (typeof kinds)[number] | "Profile";
export type Widget = { name: string; wide?: boolean; hidden?: boolean };
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  day: string;
  blockDay?: string;
  time?: string;
  end?: string;
  note?: string;
  done?: boolean;
  completedAt?: string;
  priority?: number;
  priorityNames?: string[];
  tags?: string;
  color?: string;
  minutes?: number;
  goalId?: string;
  until?: string;
  pin?: boolean;
  repeat?: string;
  list?: string;
  steps?: { text: string; done: boolean }[];
  progress?: number;
  image?: string;
  mood?: number;
  period?: string;
  target?: number;
  unit?: string;
  days?: number[];
  grace?: number;
  logs?: Record<string, number>;
  paused?: boolean;
  layout?: Widget[];
  quiet?: boolean;
  week?: number;
  zone?: string;
  reminder?: number;
  source?: string;
};
export type Row = {
  id: string;
  data: Entry;
  version: number;
  role?: string;
  shared?: boolean;
  owner?: string;
  baseData?: Entry;
  dirty?: string;
  removed?: boolean;
  deletedAt?: number;
  blocked?: string;
  resolving?: boolean;
  successor?: Entry;
  waitingFor?: string;
  conflict?: boolean;
  remote?: Entry;
  updated?: string;
};
export const defaults: Widget[] = [
  "Priorities",
  "Schedule",
  "Habits",
  "Goals",
  "Reflection",
].map((name) => ({ name, wide: name === "Reflection" }));
export const fresh = (kind: Kind, day = date()): Entry => ({
  kind,
  day,
  title: "",
  id: crypto.randomUUID(),
});
export const repeats = [
  "Daily",
  "Weekdays",
  "Weekly",
  "Every two weeks",
  "Monthly",
  "Yearly",
];
export const colors = ["Slate", "Pine", "Ocean", "Amber", "Rose"];
export function nextDay(day: string, repeat: string) {
  if (repeat === "Weekdays") {
    let next = shift(day, 1);
    while ([0, 6].includes(parseISO(next).getDay())) next = shift(next, 1);
    return next;
  }
  if (repeat === "Monthly" || repeat === "Yearly")
    return date(addMonths(parseISO(day), repeat === "Monthly" ? 1 : 12));
  return shift(day, repeat === "Daily" ? 1 : repeat === "Weekly" ? 7 : 14);
}
export function nextTask(e: Entry): Entry | undefined {
  if (!e.repeat || !e.day) return;
  const day = nextDay(e.day, e.repeat);
  if (e.until && day > e.until) return;
  return {
    ...e,
    id: crypto.randomUUID(),
    day,
    blockDay: undefined,
    done: false,
    completedAt: undefined,
    pin: false,
    source: e.id,
    steps: e.steps?.map((s) => ({ ...s, done: false })),
  };
}
export const percent = (e: Entry) =>
  e.steps?.length
    ? Math.round((100 * e.steps.filter((s) => s.done).length) / e.steps.length)
    : e.progress || 0;
export function habit(e: Entry, day: string, week = 1) {
  const weekly = e.period === "Weekly",
    monthly = e.period === "Monthly",
    opts = { weekStartsOn: week as 0 | 1 },
    logs = e.logs || {},
    target = e.target || 1;
  const start = (d: Date) =>
    weekly ? startOfWeek(d, opts) : monthly ? startOfMonth(d) : d;
  const end = (d: Date) =>
    weekly ? endOfWeek(d, opts) : monthly ? endOfMonth(d) : d;
  const eligible = (d: Date) => !e.days?.length || e.days.includes(d.getDay());
  const sum = (d: Date) =>
    eachDayOfInterval({ start: start(d), end: end(d) }).reduce(
      (n, x) => n + (eligible(x) ? logs[date(x)] || 0 : 0),
      0,
    );
  const current = parseISO(day),
    value = sum(current);
  let streak = 0,
    grace = e.grace || 0;
  const first = Object.keys(logs).sort()[0];
  if (first && isDate(first))
    for (
      let d = start(current);
      date(end(d)) >= first;
      d = weekly ? subWeeks(d, 1) : monthly ? subMonths(d, 1) : addDays(d, -1)
    ) {
      if (!weekly && !monthly && !eligible(d)) continue;
      if (sum(d) >= target) streak++;
      else if (date(d) !== date(start(current)) && grace-- <= 0) break;
    }
  return {
    value,
    target,
    streak,
    eligible: eligible(current),
    remaining: Math.max(0, target - value),
  };
}
export const isDate = (s: string) =>
  typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(+parseISO(s));
type LegacyDay = {
  tasks?: { text: string; done?: boolean }[];
  plans?: { text: string }[];
  checks?: Record<string, boolean>;
  journal?: string;
  mood?: number;
};
type LegacyFile = {
  habits: { id: string; text: string }[];
  goals: { text: string; value: number }[];
  days: Record<string, LegacyDay>;
};
export function legacy(x: LegacyFile): Entry[] {
  if (
    !x ||
    !Array.isArray(x.habits) ||
    !Array.isArray(x.goals) ||
    !x.days ||
    typeof x.days !== "object" ||
    Array.isArray(x.days)
  )
    throw Error("Choose a Planner JSON export.");
  const entries: Entry[] = [];
  const add = (kind: Kind, t: { text: string }, day = date()) => {
    if (typeof t.text !== "string" || !t.text.trim())
      throw Error("Missing title");
    const e = { ...fresh(kind, day), title: t.text };
    entries.push(e);
    return e;
  };
  const habits = new Map<string, Entry>();
  for (const h of x.habits) {
    if (typeof h.id !== "string" || !h.id || habits.has(h.id))
      throw Error("Invalid habit ID");
    habits.set(h.id, { ...add("Habit", h), logs: {} });
  }
  for (const g of x.goals) {
    if (!Number.isFinite(g.value)) throw Error("Invalid goal progress");
    add("Goal", g, "").progress = g.value;
  }
  for (const [s, r] of Object.entries(x.days)) {
    if (
      !r ||
      typeof r !== "object" ||
      Array.isArray(r) ||
      (r.tasks !== undefined &&
        (!Array.isArray(r.tasks) ||
          r.tasks.some(
            (t) => t.done !== undefined && typeof t.done !== "boolean",
          ))) ||
      (r.plans !== undefined && !Array.isArray(r.plans)) ||
      (r.checks !== undefined &&
        (!r.checks ||
          typeof r.checks !== "object" ||
          Array.isArray(r.checks) ||
          Object.values(r.checks).some((v) => typeof v !== "boolean"))) ||
      (r.journal !== undefined && typeof r.journal !== "string") ||
      (r.mood !== undefined &&
        (!Number.isInteger(r.mood) || r.mood < -1 || r.mood > 4))
    )
      throw Error("Invalid legacy day");
    const day = s
      .split("-")
      .map((v) => v.padStart(2, "0"))
      .join("-");
    if (!isDate(day)) throw Error("Invalid date " + s);
    for (const t of r.tasks || []) add("Task", t, day).done = !!t.done;
    for (const t of r.plans || []) add("Event", t, day);
    if (r.journal || (r.mood ?? -1) >= 0)
      Object.assign(add("Journal", { text: "Reflection" }, day), {
        note: r.journal,
        mood: r.mood,
      });
    for (const [id, v] of Object.entries(r.checks || {}))
      if (v) {
        const h = habits.get(id);
        if (!h) throw Error("Unknown habit on " + day);
        h.logs![day] = 1;
      }
  }
  for (const h of habits.values()) {
    h.day = Object.keys(h.logs!).sort()[0] || date();
    entries.push(h);
  }
  return entries.filter((e) => e.kind !== "Habit" || e.logs);
}

const fields = {
  Task: "blockDay time end reminder list repeat steps pin done source completedAt priority tags color minutes goalId until",
  Event: "time end reminder repeat until",
  Habit: "target unit period days grace logs paused",
  Goal: "progress steps image",
  Journal: "mood",
  Profile: "layout quiet week zone priorityNames",
};
export function validate(e: Entry) {
  const string = (v: unknown) => typeof v === "string";
  if (
    !e ||
    !Object.hasOwn(fields, e.kind) ||
    Object.keys(e).some(
      (k) =>
        e[k as keyof Entry] !== undefined &&
        !("id kind title day note " + fields[e.kind]).split(" ").includes(k),
    ) ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(e.id) ||
    (e.source !== undefined &&
      (typeof e.source !== "string" ||
        !/^[a-zA-Z0-9_-]{1,100}$/.test(e.source) ||
        e.source === e.id)) ||
    (e.kind !== "Profile" && !e.title?.trim()) ||
    [e.pin, e.done, e.paused, e.quiet].some(
      (v) => v !== undefined && typeof v !== "boolean",
    ) ||
    (e.end && (!e.time || e.end <= e.time)) ||
    (e.time && !e.day && !e.blockDay) ||
    (e.blockDay !== undefined && typeof e.blockDay !== "string") ||
    (e.blockDay && !e.time) ||
    (e.reminder !== undefined &&
      (!e.time || ![-1, 0, 5, 15, 30, 60].includes(e.reminder))) ||
    (e.until !== undefined &&
      (typeof e.until !== "string" ||
        (e.until &&
          (!e.day || !e.repeat || !isDate(e.until) || e.until < e.day)))) ||
    (e.completedAt !== undefined &&
      (!e.done ||
        typeof e.completedAt !== "string" ||
        !/^\d{4}-\d\d-\d\dT/.test(e.completedAt) ||
        !Number.isFinite(Date.parse(e.completedAt)))) ||
    (e.priorityNames !== undefined &&
      (!Array.isArray(e.priorityNames) ||
        e.priorityNames.length !== 5 ||
        e.priorityNames.some(
          (n) => typeof n !== "string" || !n.trim() || n.length > 24,
        ))) ||
    (e.priority !== undefined &&
      (!Number.isInteger(e.priority) || e.priority < 0 || e.priority > 5)) ||
    (e.minutes !== undefined &&
      (!Number.isInteger(e.minutes) || e.minutes < 1 || e.minutes > 1440)) ||
    (e.color !== undefined && !colors.includes(e.color)) ||
    (e.tags !== undefined && typeof e.tags !== "string") ||
    (e.goalId !== undefined &&
      (typeof e.goalId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,100}$/.test(e.goalId))) ||
    (e.repeat !== undefined && !["", ...repeats].includes(e.repeat)) ||
    (e.period !== undefined &&
      !["Daily", "Weekly", "Monthly"].includes(e.period)) ||
    (e.week !== undefined && ![0, 1].includes(e.week)) ||
    (e.target !== undefined &&
      (!Number.isSafeInteger(e.target) || e.target < 1)) ||
    (e.grace !== undefined &&
      (!Number.isInteger(e.grace) || e.grace < 0 || e.grace > 31)) ||
    (e.progress !== undefined && (e.progress < 0 || e.progress > 100)) ||
    (e.mood !== undefined &&
      (!Number.isInteger(e.mood) || e.mood < -1 || e.mood > 4)) ||
    (e.blockDay && !isDate(e.blockDay)) ||
    !string(e.id) ||
    !string(e.title) ||
    !string(e.day) ||
    (e.day && !isDate(e.day)) ||
    (!e.day && ["Event", "Journal", "Habit"].includes(e.kind)) ||
    ![...kinds, "Profile"].includes(e.kind) ||
    [e.note, e.repeat, e.unit, e.list, e.image, e.period, e.zone].some(
      (v) => v !== undefined && !string(v),
    ) ||
    [e.time, e.end].some(
      (v) =>
        v !== undefined &&
        (!string(v) || (v !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v))),
    ) ||
    (e.steps !== undefined &&
      (!Array.isArray(e.steps) ||
        e.steps.some(
          (s) =>
            !s ||
            Object.keys(s).some((k) => !["text", "done"].includes(k)) ||
            !string(s.text) ||
            typeof s.done !== "boolean",
        ))) ||
    (e.days !== undefined &&
      (!Array.isArray(e.days) ||
        e.days.some((n) => !Number.isInteger(n) || n < 0 || n > 6))) ||
    (e.logs !== undefined &&
      (!e.logs ||
        Array.isArray(e.logs) ||
        typeof e.logs !== "object" ||
        Object.entries(e.logs).some(
          ([k, v]) => !isDate(k) || !Number.isFinite(v) || v < 0,
        ))) ||
    [e.target, e.grace, e.progress, e.mood, e.reminder].some(
      (v) => v !== undefined && !Number.isFinite(v),
    ) ||
    (e.image &&
      !/^data:image\/jpeg;base64,\/9j[0-9A-Za-z+/]+={0,2}$/.test(e.image)) ||
    (e.layout !== undefined &&
      (!Array.isArray(e.layout) ||
        e.layout.length !== defaults.length ||
        new Set(e.layout.map((w) => w?.name)).size !== defaults.length ||
        e.layout.some(
          (w) =>
            !w ||
            Object.keys(w).some(
              (k) => !["name", "wide", "hidden"].includes(k),
            ) ||
            [w.hidden, w.wide].some(
              (v) => v !== undefined && typeof v !== "boolean",
            ) ||
            !defaults.some((d) => d.name === w.name),
        )))
  )
    throw Error("Invalid planner entry. Check dates and field values.");
  if (e.zone) new Intl.DateTimeFormat("en", { timeZone: e.zone });
  return e;
}

export function mergeChanges(
  base: Entry,
  local: Entry,
  remote: Entry,
): Entry | undefined {
  const equal = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  const next = { ...remote };
  for (const field of new Set([
    ...Object.keys(base),
    ...Object.keys(local),
  ]) as Set<keyof Entry>) {
    if (equal(base[field], local[field]) || equal(local[field], remote[field]))
      continue;
    // Two devices can finish the same occurrence at different instants.
    if (
      field === "completedAt" &&
      !base.done &&
      local.done &&
      remote.done &&
      remote.completedAt
    )
      continue;
    if (!equal(base[field], remote[field])) return;
    Object.assign(next, { [field]: local[field] });
  }
  return next;
}
