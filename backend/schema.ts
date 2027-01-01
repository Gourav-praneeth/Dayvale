import {
  pgSchema,
  text,
  integer,
  jsonb,
  boolean,
  primaryKey,
  index,
  uuid,
  check,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { Entry } from "../src/model.ts";
export const planner = pgSchema("dayvale");
export const members = planner.table(
  "members",
  { email: text().primaryKey() },
  (m) => [check("lowercase_email", sql`${m.email} = lower(${m.email})`)],
);
export const items = planner.table(
  "items",
  {
    id: text().primaryKey(),
    account: text().notNull(),
    data: jsonb().$type<Entry>().notNull(),
    version: integer().notNull().default(1),
    removed: boolean().notNull().default(false),
    photo: text(),
  },
  (t) => [index("owner_idx").on(t.account)],
);
export const grants = planner.table(
  "grants",
  {
    item: text()
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    recipient: text().notNull(),
    permission: text().$type<"view" | "edit">().notNull(),
  },
  (g) => [
    primaryKey({ columns: [g.item, g.recipient] }),
    index("recipient_idx").on(g.recipient),
    check("permission", sql`${g.permission} in ('view','edit')`),
  ],
);
export const receipts = planner.table(
  "receipts",
  {
    actor: text().notNull(),
    operation: uuid().notNull(),
    version: integer().notNull(),
  },
  (r) => [primaryKey({ columns: [r.actor, r.operation] })],
);
export const garbage = planner.table("garbage", {
  path: text().primaryKey(),
  created: timestamp().notNull().defaultNow(),
});
