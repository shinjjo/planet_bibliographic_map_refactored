import { NextResponse } from "next/server";
import { getSql, hasDatabase } from "@/lib/db";
import { isPlanetKey } from "@/lib/planets";

/**
 * GET /api/<planet>/search?q=<text>
 * Feature-name autocomplete. Returns up to 10 matches with a point to fly to.
 * Prefix matches rank first, then shorter names.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ planet: string }> }
) {
  const { planet } = await params;
  if (!isPlanetKey(planet)) {
    return NextResponse.json({ error: "unknown planet" }, { status: 404 });
  }

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 1) return NextResponse.json({ results: [] });
  if (!hasDatabase()) return NextResponse.json({ results: [], warning: "DATABASE_URL not set" });

  const sql = getSql();
  const like = `%${q}%`;
  const prefix = `${q}%`;
  try {
    // Navigate using geom (already normalized to -180..180), not center_lon (stored 0-360).
    // ST_PointOnSurface guarantees a point inside the feature. Paper count via stats(total).
    const rows = await sql`
      SELECT f.id, f.name, f.feature_type,
        ST_X(ST_PointOnSurface(f.geom)) AS lon,
        ST_Y(ST_PointOnSurface(f.geom)) AS lat,
        COALESCE(sp.value, 0)::int AS papers
      FROM features f
      LEFT JOIN stats sp
        ON sp.feature_id = f.id AND sp.period = 'total' AND sp.metric = 'papers'
      WHERE f.target = ${planet} AND f.name ILIKE ${like}
      ORDER BY (f.name ILIKE ${prefix}) DESC, COALESCE(sp.value, 0) DESC, length(f.name), f.name
      LIMIT 10`;
    return NextResponse.json({ results: rows });
  } catch (err) {
    console.error("search query failed:", err);
    return NextResponse.json({ error: "query failed" }, { status: 500 });
  }
}
