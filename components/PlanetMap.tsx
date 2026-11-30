"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import "ol/ol.css";
import Map from "ol/Map";
import View from "ol/View";
import ImageLayer from "ol/layer/Image";
import Static from "ol/source/ImageStatic";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import GeoJSON from "ol/format/GeoJSON";
import { bbox as bboxStrategy } from "ol/loadingstrategy";
import { Style, Stroke, Fill, Circle as CircleStyle } from "ol/style";
import type { FeatureLike } from "ol/Feature";
import type { PlanetConfig } from "@/lib/planets";
import FeaturePanel from "@/components/FeaturePanel";
import SearchBox, { type SearchResult } from "@/components/SearchBox";

export interface SelectedFeature {
  id: string;
  name: string;
}

/** Zoom at which the overview bubble layer hands off to the detail polygon layer. */
const DETAIL_ZOOM = 5;

/**
 * Sequential scale by total paper count. Index 0 = "no papers"; higher buckets get
 * warmer/brighter colors, which read well on the dark basemap.
 * (Plain data only — OpenLayers Style objects are built on the client in useEffect,
 * because constructing CircleStyle touches `document` and would crash during SSR.)
 */
const PAPER_LEVELS = [
  { max: 0, label: "0", color: "rgba(148,163,184,0.5)", fill: "rgba(148,163,184,0.08)" },
  { max: 5, label: "1–5", color: "#fcd34d", fill: "rgba(252,211,77,0.55)" },
  { max: 20, label: "6–20", color: "#fbbf24", fill: "rgba(251,191,36,0.6)" },
  { max: 50, label: "21–50", color: "#fb923c", fill: "rgba(251,146,60,0.65)" },
  { max: 150, label: "51–150", color: "#f87171", fill: "rgba(248,113,113,0.7)" },
  { max: Infinity, label: "151+", color: "#dc2626", fill: "rgba(220,38,38,0.75)" },
];

function paperLevel(n: number): number {
  for (let i = 0; i < PAPER_LEVELS.length; i++) {
    if (n <= PAPER_LEVELS[i].max) return i;
  }
  return PAPER_LEVELS.length - 1;
}

/** Bubble radius grows with paper count (sqrt scale, clamped). */
function bubbleRadius(papers: number): number {
  return Math.min(4 + Math.sqrt(papers) * 1.1, 22);
}

/**
 * Planar area used to rank overlapping features: smaller = more specific.
 * Points/lines count as 0 so they win over any polygon beneath them.
 */
function featureArea(f: FeatureLike): number {
  const g = f.getGeometry();
  if (!g) return Infinity;
  const t = g.getType();
  if (t === "Polygon" || t === "MultiPolygon") {
    return (g as unknown as { getArea(): number }).getArea();
  }
  return 0;
}

export default function PlanetMap({ config }: { config: PlanetConfig }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // URL is the source of truth for selection + year filter.
  const featureId = searchParams.get("feature");
  const yearsParam = searchParams.get("years") ?? "";
  const years = useMemo(
    () => (yearsParam ? yearsParam.split(",").filter(Boolean) : []),
    [yearsParam]
  );

  const setUrl = useCallback(
    (next: { feature?: string | null; years?: string[] | null }) => {
      const sp = new URLSearchParams(searchParams.toString());
      if ("feature" in next) next.feature ? sp.set("feature", next.feature) : sp.delete("feature");
      if ("years" in next)
        next.years && next.years.length ? sp.set("years", next.years.join(",")) : sp.delete("years");
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, router, pathname]
  );
  // Latest setUrl for use inside the (once-created) map event handlers.
  const urlRef = useRef(setUrl);
  urlRef.current = setUrl;

  const selectedIdRef = useRef<string | null>(featureId);
  const mapInstanceRef = useRef<Map | null>(null);
  const layersRef = useRef<{ bubble: VectorLayer; poly: VectorLayer } | null>(null);

  // Reflect URL-selected feature into the map highlight.
  useEffect(() => {
    selectedIdRef.current = featureId;
    layersRef.current?.bubble.changed();
    layersRef.current?.poly.changed();
  }, [featureId]);

  useEffect(() => {
    if (!mapRef.current) return;

    // --- Styles (built here, on the client; CircleStyle touches document) ---
    const selectedStyle = new Style({
      stroke: new Stroke({ color: "#f59e0b", width: 2.5 }),
      fill: new Fill({ color: "rgba(245, 158, 11, 0.2)" }),
      image: new CircleStyle({
        radius: 7,
        stroke: new Stroke({ color: "#f59e0b", width: 2.5 }),
        fill: new Fill({ color: "rgba(245, 158, 11, 0.5)" }),
      }),
    });

    // Bubble (overview) styles, cached by level + quantized radius.
    const bubbleCache = new globalThis.Map<string, Style>();
    const bubbleStyle = (f: FeatureLike): Style | undefined => {
      const papers = (f.get("papers") as number) ?? 0;
      if (papers <= 0) return undefined; // hide empty features at overview → declutter
      const lvl = paperLevel(papers);
      const r = Math.round(bubbleRadius(papers));
      const key = `${lvl}-${r}`;
      let s = bubbleCache.get(key);
      if (!s) {
        const l = PAPER_LEVELS[lvl];
        s = new Style({
          image: new CircleStyle({
            radius: r,
            fill: new Fill({ color: l.fill }),
            stroke: new Stroke({ color: l.color, width: 1.2 }),
          }),
        });
        bubbleCache.set(key, s);
      }
      return s;
    };

    // Polygon (detail) styles: outline-only, with a marker for point features.
    const polyStyles = PAPER_LEVELS.map(
      (l) =>
        new Style({
          stroke: new Stroke({ color: l.color, width: 1.4 }),
          image: new CircleStyle({
            radius: 4,
            fill: new Fill({ color: l.fill }),
            stroke: new Stroke({ color: l.color, width: 1.2 }),
          }),
        })
    );

    const isSelected = (f: FeatureLike) =>
      f.getId() === selectedIdRef.current || f.get("id") === selectedIdRef.current;

    // Overview: one bubble per feature (loaded once for the whole planet).
    const bubbleSource = new VectorSource({
      format: new GeoJSON(),
      url: `/api/${config.key}/centroids`,
    });
    const bubbleLayer = new VectorLayer({
      source: bubbleSource,
      maxZoom: DETAIL_ZOOM, // visible when zoom <= DETAIL_ZOOM
      style: (f) => (isSelected(f) ? selectedStyle : bubbleStyle(f)),
    });

    // Detail: real polygons, loaded by viewport bbox, only when zoomed in.
    const polySource = new VectorSource({
      format: new GeoJSON(),
      strategy: bboxStrategy,
      url: (extent) => `/api/${config.key}/features?bbox=${extent.join(",")}`,
    });
    const polyLayer = new VectorLayer({
      source: polySource,
      minZoom: DETAIL_ZOOM, // visible when zoom > DETAIL_ZOOM
      renderOrder: (a, b) => featureArea(b) - featureArea(a),
      style: (f) => {
        if (isSelected(f)) return selectedStyle;
        return polyStyles[paperLevel((f.get("papers") as number) ?? 0)];
      },
    });

    const base = new ImageLayer({
      source: new Static({
        url: config.basemap,
        projection: "EPSG:4326",
        imageExtent: [-180, -90, 180, 90],
      }),
    });

    const map = new Map({
      target: mapRef.current,
      layers: [base, polyLayer, bubbleLayer],
      view: new View({
        projection: "EPSG:4326",
        center: config.center,
        zoom: config.zoom,
        minZoom: 1,
        maxZoom: 12,
        extent: [-180, -90, 180, 90],
      }),
    });
    mapInstanceRef.current = map;
    layersRef.current = { bubble: bubbleLayer, poly: polyLayer };

    map.on("singleclick", (evt) => {
      // Collect features under the click from whichever vector layer is active,
      // and pick the smallest-area (most specific) one.
      const candidates = map.getFeaturesAtPixel(evt.pixel, {
        hitTolerance: 5,
        layerFilter: (l) => l === bubbleLayer || l === polyLayer,
      }) as FeatureLike[];

      let best: FeatureLike | undefined;
      let bestArea = Infinity;
      for (const f of candidates) {
        const id = f.get("id") ?? f.getId();
        if (id == null) continue;
        const area = featureArea(f);
        if (area < bestArea) {
          bestArea = area;
          best = f;
        }
      }

      const id = best ? String(best.get("id") ?? best.getId()) : null;
      // Changing the selected feature clears any year filter.
      urlRef.current({ feature: id, years: [] });
    });

    return () => {
      map.setTarget(undefined);
      mapInstanceRef.current = null;
      layersRef.current = null;
    };
  }, [config]);

  const flyToResult = (r: SearchResult) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const view = map.getView();
    view.animate({
      center: [r.lon, r.lat],
      zoom: Math.max(view.getZoom() ?? 2, 7),
      duration: 500,
    });
    urlRef.current({ feature: r.id, years: [] });
  };

  return (
    <>
      <div ref={mapRef} className="absolute inset-0 bg-neutral-900" />
      <SearchBox planet={config.key} onSelect={flyToResult} />
      <div className="absolute bottom-4 left-4 z-10 rounded-md border border-neutral-700 bg-neutral-900/85 px-3 py-2 text-xs text-neutral-200 shadow-lg backdrop-blur">
        <div className="mb-1 font-medium text-neutral-100">Papers</div>
        <ul className="space-y-0.5">
          {PAPER_LEVELS.slice(1).map((l) => (
            <li key={l.label} className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-3 rounded-full border"
                style={{ backgroundColor: l.fill, borderColor: l.color }}
              />
              <span>{l.label}</span>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-neutral-700 pt-1 text-[10px] text-neutral-400">
          Zoom in for actual extents
        </div>
      </div>
      {featureId && (
        <FeaturePanel
          planet={config.key}
          featureId={featureId}
          years={years}
          onToggleYear={(y) =>
            urlRef.current({
              years: years.includes(y) ? years.filter((x) => x !== y) : [...years, y],
            })
          }
          onClearYears={() => urlRef.current({ years: [] })}
          onClose={() => urlRef.current({ feature: null, years: [] })}
        />
      )}
    </>
  );
}
