import { fresh, shift, date, type Entry } from "./model";
export function sample(): Entry[] {
  const d = date();
  return [
    ...[
      "Review portfolio updates",
      "Practice coding for 30 minutes",
      "Plan meals for the week",
    ].map((title, i) => ({
      ...fresh("Task"),
      title,
      pin: true,
      done: i === 2,
      list: ["Career", "Learning", "Personal"][i],
    })),
    ...["Morning walk", "Project check-in", "Strength training"].map(
      (title, i) => ({
        ...fresh("Event"),
        title,
        time: ["08:00", "11:30", "17:00"][i],
        end: ["08:30", "12:00", "18:00"][i],
      }),
    ),
    ...["Drink water", "Read for 20 minutes", "Journal before bed"].map(
      (title, i) => ({
        ...fresh("Habit", shift(d, -6)),
        title,
        target: i ? 1 : 8,
        unit: i ? "times" : "glasses",
        logs: Object.fromEntries(
          Array.from({ length: 7 }, (_, n) => [
            shift(d, n - 6),
            n === 6 ? ([4, 1, 0][i] ?? 0) : (n + i) % 3 ? (i ? 1 : 8) : 0,
          ]),
        ),
      }),
    ),
    ...["Build my portfolio", "Read 12 books"].map((title, i) => ({
      ...fresh("Goal", shift(d, 60)),
      title,
      progress: [65, 25][i],
    })),
  ];
}
