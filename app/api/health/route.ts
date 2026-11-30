import { NextResponse } from "next/server";
import { getSql, hasDatabase } from "@/lib/db";

/**
 * Lightweight health/keep-warm endpoint.
 * Hit daily by a Vercel Cron (see vercel.json) so the Supabase free-tier project
 * does not pause after 7 days of inactivity (a trivial query counts as activity).
 */
export async function GET() {
  const ts = new Date().toISOString();
  if (!hasDatabase()) {
    return NextResponse.json({ ok: false, db: false, reason: "DATABASE_URL not set", ts });
  }
  try {
    const sql = getSql();
    const rows = await sql`SELECT 1 AS ok`;
    return NextResponse.json({ ok: true, db: rows[0]?.ok === 1, ts });
  } catch (err) {
    console.error("health check db query failed:", err);
    return NextResponse.json({ ok: false, db: false, error: "query failed", ts }, { status: 500 });
  }
}
