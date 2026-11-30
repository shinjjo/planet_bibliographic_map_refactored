/**
 * Postgres client (postgres-js) for API route handlers.
 * Spatial queries use the tagged-template `sql` directly (PostGIS functions).
 * Lazily initialized so the app builds/runs even without DATABASE_URL set yet.
 */
import postgres from "postgres";

let _sql: ReturnType<typeof postgres> | null = null;

export function getSql() {
  if (_sql) return _sql;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  // Cloud Postgres (Supabase pooler) requires TLS; local docker/supabase does not.
  const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  _sql = postgres(url, {
    max: 5,
    idle_timeout: 20,
    prepare: false, // friendlier to serverless/pooled connections
    ssl: isLocal ? undefined : "require",
  });
  return _sql;
}

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL);
}
