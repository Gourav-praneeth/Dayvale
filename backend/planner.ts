import { requestFor, type Responses } from "../src/contracts/api.ts";
import { and, eq, or, isNotNull, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { members, grants, receipts, items, garbage } from "./schema.ts";
import { stableId } from "../src/backup.ts";
import { nextTask, type Entry } from "../src/model.ts";
export interface Files {
  put(path: string, data: string): Promise<void>;
  get(path: string): Promise<string>;
  remove(path: string): Promise<void>;
}
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
function deny(): never {
  throw new Problem(403, "Access denied. Use an invited, verified account.");
}
function invalid(): never {
  throw new Problem(400, "Invalid planner request.");
}
function conflict(): never {
  throw new Problem(409, "Version conflict");
}
function parseCommand(name: string, input: unknown) {
  try {
    return requestFor(name, input);
  } catch {
    invalid();
  }
}
const userTable = sql`neon_auth."user" u`;
const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
export async function planner<Q extends PgQueryResultHKT>(
  db: PgDatabase<Q>,
  files: Files,
  me: string,
  name: string,
  input: unknown,
): Promise<Responses[keyof Responses]> {
  if (!idPattern.test(me)) invalid();
  const { action, body } = parseCommand(name, input);
  // Only verified users from the same Auth branch can access an invited address.
  const [member] = await db
    .select({ email: members.email })
    .from(members)
    .where(
      sql`exists(select 1 from ${userTable} where u.id::text=${me} and u."emailVerified" and lower(u.email)=${members.email})`,
    );
  if (!member) deny();
  if (action === "read") {
    const records = await db
      .select({
        id: items.id,
        owner: sql<string>`u.email`,
        role: sql<
          "owner" | "view" | "edit"
        >`case when ${items.account}=${me} then 'owner' else ${grants.permission} end`,
        shared: sql<boolean>`exists(select 1 from ${grants} g where g.item=${items.id})`,
        data: sql<Entry | null>`case when (${JSON.stringify(body.known ?? {})}::jsonb ->> ${items.id}) = ${items.version}::text then null else ${items.data} end`,
        version: items.version,
        photo: items.photo,
      })
      .from(items)
      .innerJoin(userTable, sql`u.id::text=${items.account}`)
      .leftJoin(
        grants,
        and(eq(items.id, grants.item), eq(grants.recipient, me)),
      )
      .where(
        and(
          eq(items.removed, false),
          or(eq(items.account, me), isNotNull(grants.recipient)),
        ),
      );
    // Always return current visibility and roles, even if the item content is unchanged.
    return Promise.all(
      records.map(async ({ photo, data, ...meta }) => {
        if (!data) return meta;
        if (photo) data.image = await files.get(photo);
        return { ...meta, data };
      }),
    );
  }
  if (action === "share") {
    const { key, address, permission } = body;
    return db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(items)
        .where(
          and(
            eq(items.id, key),
            eq(items.account, me),
            eq(items.removed, false),
          ),
        )
        .for("update");
      if (!item || item.data.kind === "Profile") deny();
      if (address !== undefined) {
        const [recipient] = await tx
          .select({ id: sql<string>`u.id::text` })
          .from(userTable)
          .where(
            sql`lower(u.email)=${address.trim().toLowerCase()} and u."emailVerified"`,
          );
        if (!recipient || recipient.id === me) deny();
        if (permission === "remove")
          await tx
            .delete(grants)
            .where(
              and(eq(grants.item, key), eq(grants.recipient, recipient.id)),
            );
        else {
          const [allowed] = await tx
            .select()
            .from(members)
            .where(eq(members.email, address.trim().toLowerCase()));
          if (!allowed) deny();
          await tx
            .insert(grants)
            .values({ item: key, recipient: recipient.id, permission })
            .onConflictDoUpdate({
              target: [grants.item, grants.recipient],
              set: { permission },
            });
        }
      }
      return tx
        .select({ email: sql<string>`u.email`, role: grants.permission })
        .from(grants)
        .innerJoin(userTable, sql`u.id::text=${grants.recipient}`)
        .where(eq(grants.item, key));
    });
  }
  const { payload, base, operation, personal, deleting } = body;
  if (payload.kind === "Profile" && payload.id !== me) deny();
  const { image, ...rest } = payload;
  if (image && payload.kind !== "Goal") invalid();
  const id = payload.id;
  const child = body.successor;
  if (
    child &&
    (child.id !== (await stableId("repeat", id)) ||
      child.day !== nextTask(payload)?.day)
  )
    invalid();
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${me + operation},0))`,
    );
    const [receipt] = await tx
      .select()
      .from(receipts)
      .where(and(eq(receipts.actor, me), eq(receipts.operation, operation)));
    if (receipt) return receipt.version;
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${id},1))`,
    );
    const [item] = await tx
      .select()
      .from(items)
      .where(eq(items.id, id))
      .for("update");
    if (item) {
      const access = await tx.select().from(grants).where(eq(grants.item, id));
      if (
        item.account !== me &&
        (deleting ||
          !access.some((g) => g.recipient === me && g.permission === "edit"))
      )
        deny();
      if (
        item.removed ||
        item.version !== base ||
        item.data.kind !== payload.kind ||
        (personal && access.length)
      )
        conflict();
    } else if (base !== 0) conflict();
    // Serialize schedule decisions by owner, including writes from an editor.
    const owner = item?.account ?? me;
    if (!deleting && (payload.kind === "Journal" || payload.kind === "Task")) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${owner},2))`,
      );
      const other = and(
        eq(items.account, owner),
        eq(items.removed, false),
        sql`${items.id} <> ${id}`,
      );
      const count = async (condition: ReturnType<typeof sql>) => {
        const [r] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(items)
          .where(and(other, condition));
        return r!.n;
      };
      if (
        payload.kind === "Journal" &&
        (await count(
          sql`${items.data}->>'kind'='Journal' and ${items.data}->>'day'=${payload.day}`,
        ))
      )
        throw new Problem(
          422,
          "A reflection already exists for this date. Change the date or combine the texts.",
        );
      if (
        payload.pin &&
        (await count(
          sql`${items.data}->>'kind'='Task' and ${items.data}->>'day'=${payload.day} and ${items.data}->>'pin'='true'`,
        )) >= 3
      )
        throw new Problem(
          422,
          "Three priorities already exist. Unpin a task or change the date.",
        );
      if (
        payload.source &&
        (await count(sql`${items.data}->>'source'=${payload.source}`))
      )
        throw new Problem(
          422,
          "A repeat already exists. Save this occurrence as a separate task.",
        );
      if (child) {
        if (await count(sql`${items.data}->>'source'=${id}`)) conflict();
        const result = await tx
          .insert(items)
          .values({ id: child.id, account: owner, data: child })
          .onConflictDoNothing()
          .returning({ id: items.id });
        if (!result.length) conflict();
      }
    }
    const version = (base || 0) + 1;
    let photo = null;
    if (image && !deleting) {
      photo = "goals/" + crypto.randomUUID() + ".jpg";
      await files.put(photo, image);
    }
    const values = {
      version,
      data: deleting ? { id, kind: payload.kind, title: "", day: "" } : rest,
      removed: deleting,
      photo,
    };
    if (item) await tx.update(items).set(values).where(eq(items.id, id));
    else await tx.insert(items).values({ ...values, id, account: me });
    if (item?.photo) await tx.insert(garbage).values({ path: item.photo });
    if (deleting) await tx.delete(grants).where(eq(grants.item, id));
    await tx.insert(receipts).values({ actor: me, operation, version });
    return version;
  });
  // Delete superseded images only after the database commit, retry on later writes.
  try {
    const older = await db.select().from(garbage).limit(3);
    for (const file of older) {
      await files.remove(file.path);
      await db.delete(garbage).where(eq(garbage.path, file.path));
    }
  } catch {
    console.warn("Object cleanup pending");
  }
  return result;
}
