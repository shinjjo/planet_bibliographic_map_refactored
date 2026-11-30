/** Per-planet configuration: the whole app is driven by this map. */
export type PlanetKey = "mars" | "mercury" | "moon" | "venus";

export interface PlanetConfig {
  key: PlanetKey;
  label: string;
  /** Initial map center [lon, lat] in degrees (EPSG:4326). */
  center: [number, number];
  zoom: number;
  /** Self-hosted equirectangular basemap image (public/basemaps), shown via ImageStatic. */
  basemap: string;
  /** Whether this planet has a geologic-units layer (only Mars/Venus in the dataset). */
  hasUnits: boolean;
  /** Body radius (m) — reference only; coordinates are treated as EPSG:4326 for display. */
  radius: number;
}

export const PLANETS: Record<PlanetKey, PlanetConfig> = {
  mars: {
    key: "mars",
    label: "Mars",
    center: [0, 0],
    zoom: 2,
    basemap: "/basemaps/mars.jpg",
    hasUnits: true,
    radius: 3396190,
  },
  mercury: {
    key: "mercury",
    label: "Mercury",
    center: [0, 0],
    zoom: 2,
    basemap: "/basemaps/mercury.jpg",
    hasUnits: false,
    radius: 2439400,
  },
  moon: {
    key: "moon",
    label: "Moon",
    center: [0, 0],
    zoom: 2,
    basemap: "/basemaps/moon.jpg",
    hasUnits: false,
    radius: 1737400,
  },
  venus: {
    key: "venus",
    label: "Venus",
    center: [0, 0],
    zoom: 2,
    basemap: "/basemaps/venus.jpg",
    hasUnits: false,
    radius: 6051800,
  },
};

export const PLANET_KEYS = Object.keys(PLANETS) as PlanetKey[];

export function isPlanetKey(v: string): v is PlanetKey {
  return v in PLANETS;
}
