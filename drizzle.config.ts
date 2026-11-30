import type { Config } from "drizzle-kit";

export default {
  schema: "./db/schema.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  // PostGIS extension is managed manually (CREATE EXTENSION postgis) — see db/extensions.sql.
} satisfies Config;
