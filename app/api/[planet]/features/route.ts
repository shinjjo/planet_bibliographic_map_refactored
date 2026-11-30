import { NextResponse } from "next/server";
import { getSql, hasDatabase } from "@/lib/db";
import { isPlanetKey } from "@/lib/planets";

/**
 * GET /api/<planet>/features?bbox=minLon,minLat,maxLon,maxLat
 * Returns a GeoJSON FeatureCollection, restricted to the viewport bbox when provided
 * (spatial index via geom && ST_MakeEnvelope). Geometry emitted with ST_AsGeoJSON.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ planet: string }> }
) {
  const { planet } = await params;
  if (!isPlanetKey(planet)) {
    return NextResponse.json({ error: "unknown planet" }, { status: 404 });
  }
  if (!hasDatabase()) {
    return NextResponse.json(
      { type: "FeatureCollection", features: [], warning: "DATABASE_URL not set" },
      { status: 200 }
    );
  }

  const url = new URL(req.url);
  const bbox = url.searchParams.get("bbox");
  const sql = getSql();

  try {
    let rows;
    if (bbox) {
      const [minLon, minLat, maxLon, maxLat] = bbox.split(",").map(Number);
      if ([minLon, minLat, maxLon, maxLat].some((n) => !Number.isFinite(n))) {
        return NextResponse.json({ error: "invalid bbox" }, { status: 400 });
      }
      // Zoom-adaptive simplification: tolerance ≈ one screen pixel in degrees
      // (viewport width / ~1200px). Zoomed out → coarse (tiny payload); zoomed in → full detail.
      const tol = Math.max((maxLon - minLon) / 1200, 0);
      rows = await sql`
        SELECT jsonb_build_object(
          'type', 'FeatureCollection',
          'features', coalesce(jsonb_agg(jsonb_build_object(
            'type', 'Feature',
            'id', f.id,
            'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(f.geom, ${tol}), 5)::jsonb,
            'properties', jsonb_build_object(
              'id', f.id, 'name', f.name, 'feature_type', f.feature_type,
              'diameter', f.diameter, 'geometry_source', f.geometry_type,
              'papers', coalesce(sp.value, 0)
            )
          )), '[]'::jsonb)
        ) AS fc
        FROM features f
        LEFT JOIN stats sp
          ON sp.feature_id = f.id AND sp.period = 'total' AND sp.metric = 'papers'
        WHERE f.target = ${planet}
          AND f.geom && ST_MakeEnvelope(${minLon}, ${minLat}, ${maxLon}, ${maxLat}, 4326)`;
    } else {
      rows = await sql`
        SELECT jsonb_build_object(
          'type', 'FeatureCollection',
          'features', coalesce(jsonb_agg(jsonb_build_object(
            'type', 'Feature',
            'id', f.id,
            'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(f.geom, 0.05), 5)::jsonb,
            'properties', jsonb_build_object(
              'id', f.id, 'name', f.name, 'feature_type', f.feature_type,
              'diameter', f.diameter, 'geometry_source', f.geometry_type,
              'papers', coalesce(sp.value, 0)
            )
          )), '[]'::jsonb)
        ) AS fc
        FROM features f
        LEFT JOIN stats sp
          ON sp.feature_id = f.id AND sp.period = 'total' AND sp.metric = 'papers'
        WHERE f.target = ${planet}`;
    }
    return NextResponse.json(rows[0].fc);
  } catch (err) {
    console.error("features query failed:", err);
    return NextResponse.json({ error: "query failed" }, { status: 500 });
  }
}
