import {
  addMonths,
  differenceInCalendarMonths,
  format,
  parseISO,
} from "date-fns";
import { type Entry, shift, date } from "./model.ts";
export const fmtDay = (day: string) =>
  day ? format(parseISO(day), "EEE, MMM d") : "Inbox";
export const block = (e: Entry) => e.blockDay || e.day;
export const overdue = (e: Entry, today: string) =>
  !!e.day && e.day < today && !e.done;
export const weekDays = (start: string) =>
  Array.from({ length: 7 }, (_, i) => shift(start, i));

export function occurs(e: Entry, d: string) {
  const start = block(e);
  if (start === d) return true;
  if (
    e.kind !== "Event" ||
    !e.repeat ||
    !start ||
    start > d ||
    (e.until && e.until < d)
  )
    return false;
  if (e.repeat === "Daily") return true;
  if (e.repeat === "Weekdays") return ![0, 6].includes(new Date(d).getUTCDay());
  if (e.repeat === "Weekly" || e.repeat === "Every two weeks")
    return (
      (Date.parse(d) - Date.parse(start)) %
        (86400000 * (e.repeat === "Weekly" ? 7 : 14)) ===
      0
    );
  const delta = differenceInCalendarMonths(parseISO(d), parseISO(start));
  return (
    (e.repeat !== "Yearly" || delta % 12 === 0) &&
    date(addMonths(parseISO(start), delta)) === d
  );
}
export function agenda(entries: Entry[], day: string) {
  return entries
    .filter(
      (e) =>
        (e.kind === "Event" || (e.kind === "Task" && e.time)) && occurs(e, day),
    )
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
}
function minute(t: string) {
  return +t.slice(0, 2) * 60 + +t.slice(3);
}
export function duration(e: Entry) {
  return e.time && e.end
    ? minute(e.end) - minute(e.time)
    : e.minutes || (e.time ? 30 : 0);
}
export function workload(entries: Entry[], day: string) {
  return entries.reduce(
    (n, e) => n + (occurs(e, day) && !e.done ? duration(e) : 0),
    0,
  );
}
export function overlaps(e: Entry, items: Entry[], day = block(e)) {
  if (!e.time || !day || e.done) return [];
  const start = minute(e.time);
  return items.filter(
    (t) =>
      t.id !== e.id &&
      t.time &&
      !t.done &&
      occurs(t, day) &&
      minute(t.time) < start + duration(e) &&
      start < minute(t.time) + duration(t),
  );
}
export function rescheduled(
  t: Entry,
  d: string,
  moveBlock: boolean,
  pin?: boolean,
) {
  return {
    ...t,
    day: d,
    blockDay: t.time && t.blockDay ? (moveBlock ? d : t.blockDay) : undefined,
    pin: pin ?? t.pin,
  };
}
const clocks = new Map<string, Intl.DateTimeFormat>();
export function wallClock(now: Date, zone: string) {
  let clock = clocks.get(zone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    clocks.set(zone, clock);
  }
  const p = Object.fromEntries(
    clock.formatToParts(now).map((v) => [v.type, v.value]),
  );
  return {
    day: p.year + "-" + p.month + "-" + p.day,
    time: p.hour + ":" + p.minute,
  };
}
// Check the offsets on both sides of a possible DST change. Choose the
// first occurrence of a repeated hour and advance across nonexistent times.
export function instant(day: string, time: string, zone: string) {
  const target = Date.parse(day + "T" + time + ":00Z");
  const local = (ms: number) => {
    const c = wallClock(new Date(ms), zone);
    return Date.parse(c.day + "T" + c.time + "Z");
  };
  const choices = [target - 86400000, target + 86400000]
    .map((t) => target + t - local(t))
    .sort((a, b) => a - b);
  return choices.find((t) => local(t) === target) ?? Math.max(...choices);
}
export function alerts(
  entries: Entry[],
  now: Date,
  zone: string,
  state: Record<string, number>,
) {
  const today = wallClock(now, zone).day;
  return [-1, 0, 1]
    .flatMap((n) => {
      const d = shift(today, n);
      return entries
        .filter(
          (e) => e.time && !e.done && Number(e.reminder) >= 0 && occurs(e, d),
        )
        .flatMap((e) => {
          const key = [e.id, d, e.time, e.reminder].join("/");
          const start = instant(d, e.time!, zone),
            snooze = state[key];
          const due = snooze ?? start - e.reminder! * 60000;
          return due > 0 && +now >= due && +now < (snooze ?? start) + 60000
            ? [{ key, e, d, start }]
            : [];
        });
    })
    .sort((a, b) => a.start - b.start);
}
const stamp = (ms: number) =>
  new Date(ms).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
function fold(line: string) {
  let length = 0,
    out = "";
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (length + size > 75) {
      out += "\r\n ";
      length = 1;
    }
    length += size;
    out += char;
  }
  return out;
}
export function calendarFile(entries: Entry[], days: string[], zone: string) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dayvale//Planner//EN",
  ];
  for (const day of days)
    for (const e of entries) {
      if (!occurs(e, day)) continue;
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + e.id + "-" + day + "@dayvale.local",
        "DTSTAMP:" + stamp(Date.now()),
        "SUMMARY:" +
          e.title.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n"),
      );
      if (e.time) {
        const start = instant(day, e.time, zone),
          end = e.end ? instant(day, e.end, zone) : start + duration(e) * 60000;
        lines.push(
          "DTSTART:" + stamp(start),
          "DTEND:" + stamp(end > start ? end : start + duration(e) * 60000),
        );
      } else
        lines.push(
          "DTSTART;VALUE=DATE:" + day.replaceAll("-", ""),
          "DTEND;VALUE=DATE:" + shift(day, 1).replaceAll("-", ""),
        );
      lines.push("END:VEVENT");
    }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
