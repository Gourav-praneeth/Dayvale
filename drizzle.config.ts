import { defineConfig } from "drizzle-kit";
export default defineConfig({
  dialect: "postgresql",
  schema: "./backend/schema.ts",
  out: "./drizzle",
  schemaFilter: ["dayvale"],
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED || "" },
});
