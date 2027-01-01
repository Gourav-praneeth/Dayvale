import { neon } from "@neondatabase/serverless";
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^\S+@\S+\.\S+$/.test(email))
  throw Error("Specify one Google account email.");
const sql = neon(process.env.DATABASE_URL_UNPOOLED);
await sql`insert into dayvale.members(email) values (${email}) on conflict do nothing`;
console.log("Member approved. No invitation email sent.");
