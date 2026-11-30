import { NextResponse } from "next/server";
import { getSql, hasDatabase } from "@/lib/db";
import { isPlanetKey } from "@/lib/planets";

/**
 * GET /api/<planet>/features/<id>/stats
 * Returns per-year series pivoted for charting:
 *   { years: [...], papers: [...], citations: [...], total: { papers, citations } }
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ planet: string; id: string }> }
) {
  const { planet, id } = await params;
  if (!isPlanetKey(planet)) {
    return NextResponse.json({ error: "unknown planet" }, { status: 404 });
  }
  if (!hasDatabase()) return NextResponse.json({ years: [], papers: [], citations: [], warning: "DATABASE_URL not set" });

  const sql = getSql();
  try {
    const meta = await sql<{ name: string; feature_type: string | null }[]>`
      SELECT name, feature_type FROM features
      WHERE target = ${planet} AND id = ${id} LIMIT 1`;
    const rows = await sql<{ period: string; metric: string; value: number }[]>`
      SELECT period, metric, value
      FROM stats
      WHERE target = ${planet} AND feature_id = ${id}`;

    const byYear = new Map<string, { papers: number; citations: number }>();
    let totalPapers = 0;
    let totalCitations = 0;
    for (const r of rows) {
      if (r.period === "total") {
        if (r.metric === "papers") totalPapers = r.value;
        if (r.metric === "citations") totalCitations = r.value;
        continue;
      }
      const e = byYear.get(r.period) ?? { papers: 0, citations: 0 };
      if (r.metric === "papers") e.papers = r.value;
      if (r.metric === "citations") e.citations = r.value;
      byYear.set(r.period, e);
    }
    const years = [...byYear.keys()].sort();
    return NextResponse.json({
      name: meta[0]?.name ?? null,
      feature_type: meta[0]?.feature_type ?? null,
      years,
      papers: years.map((y) => byYear.get(y)!.papers),
      citations: years.map((y) => byYear.get(y)!.citations),
      total: { papers: totalPapers, citations: totalCitations },
    });
  } catch (err) {
    console.error("stats query failed:", err);
    return NextResponse.json({ error: "query failed" }, { status: 500 });
  }
}
