/**
 * Drizzle schema for the Planet Bibliographic Map (Postgres + PostGIS).
 * Used by drizzle-kit to generate migrations. Spatial queries in the API use raw SQL
 * (lib/db.ts) because PostGIS functions aren't expressed through the query builder.
 */
import {
  pgTable,
  text,
  doublePrecision,
  integer,
  bigserial,
  jsonb,
  customType,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

/** PostGIS geometry column (stored as EPSG:4326). */
const geometry = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geometry(Geometry, 4326)";
  },
});

export const features = pgTable(
  "features",
  {
    id: text("id").primaryKey(), // gazetteer feature id
    target: text("target").notNull(), // 'mars' | 'mercury' | 'moon' | 'venus'
    name: text("name").notNull(),
    featureType: text("feature_type"),
    diameter: doublePrecision("diameter"),
    centerLat: doublePrecision("center_lat"),
    centerLon: doublePrecision("center_lon"),
    origin: text("origin"),
    approvalDate: text("approval_date"),
    props: jsonb("props"),
    geometrySource: text("geometry_source"), // 'polygon' | 'point'
    geom: geometry("geom").notNull(),
  },
  (t) => [index("features_target_idx").on(t.target)]
);

export const units = pgTable(
  "units",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    target: text("target").notNull(),
    unit: text("unit"),
    unitDesc: text("unit_desc"),
    sphAreaKm: doublePrecision("sph_area_km"),
    geom: geometry("geom").notNull(),
  },
  (t) => [index("units_target_idx").on(t.target)]
);

export const stats = pgTable(
  "stats",
  {
    featureId: text("feature_id").notNull(),
    target: text("target").notNull(),
    period: text("period").notNull(), // year string e.g. '2011', or 'total'
    metric: text("metric").notNull(), // 'papers' | 'citations'
    value: integer("value").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.featureId, t.period, t.metric] }),
    index("stats_feature_idx").on(t.featureId),
  ]
);

export const papers = pgTable(
  "papers",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    featureId: text("feature_id").notNull(),
    target: text("target").notNull(),
    name: text("name"),
    title: text("title"),
    author: text("author").array(),
    year: integer("year"),
    bibcode: text("bibcode"),
    pub: text("pub"),
    citationCount: integer("citation_count").default(0),
  },
  (t) => [index("papers_feature_idx").on(t.featureId)]
);
