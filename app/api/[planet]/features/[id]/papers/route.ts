import { NextResponse } from "next/server";
import { getSql, hasDatabase } from "@/lib/db";
import { isPlanetKey } from "@/lib/planets";

/** GET /api/<planet>/features/<id>/papers — publications for a feature, citation desc. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ planet: string; id: string }> }
) {
  const { planet, id } = await params;
  if (!isPlanetKey(planet)) {
    return NextResponse.json({ error: "unknown planet" }, { status: 404 });
  }
  if (!hasDatabase()) return NextResponse.json({ papers: [], warning: "DATABASE_URL not set" });

  const sql = getSql();
  try {
    const rows = await sql`
      SELECT title, author, year, bibcode, pub, citation_count
      FROM papers
      WHERE target = ${planet} AND feature_id = ${id}
      ORDER BY citation_count DESC NULLS LAST, year DESC`;
    return NextResponse.json({ papers: rows });
  } catch (err) {
    console.error("papers query failed:", err);
    return NextResponse.json({ error: "query failed" }, { status: 500 });
  }
}
