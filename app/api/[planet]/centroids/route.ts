import { NextResponse } from "next/server";
import { getSql, hasDatabase } from "@/lib/db";
import { isPlanetKey } from "@/lib/planets";

/**
 * GET /api/<planet>/centroids
 * Lightweight point layer for the zoomed-out "bubble" view: one centroid per feature
 * (from the normalized polygon geometry) plus its total paper count. No bbox — the whole
 * planet's points are small, and loading once avoids bbox-refetch gaps when zooming.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ planet: string }> }
) {
  const { planet } = await params;
  if (!isPlanetKey(planet)) {
    return NextResponse.json({ error: "unknown planet" }, { status: 404 });
  }
  if (!hasDatabase()) {
    return NextResponse.json({ type: "FeatureCollection", features: [] });
  }

  const sql = getSql();
  try {
    const rows = await sql`
      SELECT jsonb_build_object(
        'type', 'FeatureCollection',
        'features', coalesce(jsonb_agg(jsonb_build_object(
          'type', 'Feature',
          'id', f.id,
          'geometry', ST_AsGeoJSON(ST_Centroid(f.geom), 5)::jsonb,
          'properties', jsonb_build_object(
            'id', f.id, 'name', f.name, 'feature_type', f.feature_type,
            'papers', coalesce(sp.value, 0)
          )
        )), '[]'::jsonb)
      ) AS fc
      FROM features f
      LEFT JOIN stats sp
        ON sp.feature_id = f.id AND sp.period = 'total' AND sp.metric = 'papers'
      WHERE f.target = ${planet}`;
    return NextResponse.json(rows[0].fc);
  } catch (err) {
    console.error("centroids query failed:", err);
    return NextResponse.json({ error: "query failed" }, { status: 500 });
  }
}
