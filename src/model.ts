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
export function nextTask(e: Entry) {
  if (!e.repeat || !e.day) return;
  const day =
    e.repeat === "Monthly"
      ? date(addMonths(parseISO(e.day), 1))
      : shift(e.day, e.repeat === "Daily" ? 1 : 7);
  return {
    ...e,
    id: crypto.randomUUID(),
    day,
    blockDay: undefined,
    done: false,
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
export function legacy(x: any): Entry[] {
  if (!Array.isArray(x.habits) || !Array.isArray(x.goals) || !x.days)
    throw Error("Choose a Planner JSON export.");
  const entries: Entry[] = [];
  const add = (kind: Kind, t: any, day = date()) => {
    if (typeof t.text !== "string" || !t.text.trim())
      throw Error("Missing title");
    const e = { ...fresh(kind, day), title: t.text };
    entries.push(e);
    return e;
  };
  const habits = new Map<string, Entry>();
  for (const h of x.habits) habits.set(h.id, { ...add("Habit", h), logs: {} });
  for (const g of x.goals) add("Goal", g, "").progress = Number(g.value) || 0;
  for (const [s, r] of Object.entries<any>(x.days)) {
    const day = s
      .split("-")
      .map((v) => v.padStart(2, "0"))
      .join("-");
    if (!isDate(day)) throw Error("Invalid date " + s);
    for (const t of r.tasks || []) add("Task", t, day).done = !!t.done;
    for (const t of r.plans || []) add("Event", t, day);
    if (r.journal || r.mood >= 0)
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

export function validate(e: Entry) {
  const string = (v: unknown) => typeof v === "string";
  if (
    !e ||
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
          (s) => !s || !string(s.text) || typeof s.done !== "boolean",
        ))) ||
    (e.days !== undefined &&
      (!Array.isArray(e.days) ||
        e.days.some((n) => !Number.isInteger(n) || n < 0 || n > 6))) ||
    (e.logs !== undefined &&
      (!e.logs ||
        typeof e.logs !== "object" ||
        Object.entries(e.logs).some(
          ([k, v]) => !isDate(k) || !Number.isFinite(v) || v < 0,
        ))) ||
    [e.target, e.grace, e.progress, e.mood, e.reminder].some(
      (v) => v !== undefined && !Number.isFinite(v),
    ) ||
    (e.image && !e.image.startsWith("data:image/jpeg;base64,")) ||
    (e.layout !== undefined &&
      (!Array.isArray(e.layout) ||
        e.layout.some((w) => !w || !defaults.some((d) => d.name === w.name))))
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
    if (!equal(base[field], remote[field])) return;
    Object.assign(next, { [field]: local[field] });
  }
  return next;
}
