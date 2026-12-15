/**
 * Map region packs.
 *
 * One pack = one country (or area): a single PMTiles file cut from the
 * Protomaps OpenStreetMap build, plus the view settings for it. Adding a new
 * country later means adding one entry here and uploading its file — no map
 * code changes.
 *
 * Tile files live under NEXT_PUBLIC_MAP_TILES_BASE (Supabase Storage / own
 * domain in production). In dev it defaults to /map-assets/tiles, so a file
 * dropped into public/map-assets/tiles/ just works (that folder is gitignored).
 */

export type LngLatBounds = [west: number, south: number, east: number, north: number];

export type MapRegion = {
  id: string;
  name: { mn: string; en: string };
  /** Area covered by the tile file (also limits panning). */
  bounds: LngLatBounds;
  center: [lng: number, lat: number];
  zoom: number;
  minZoom: number;
  /** Highest zoom stored in the file; the map over-zooms a few levels past it. */
  dataMaxZoom: number;
  /** Protomaps build the file was cut from (YYYYMMDD) — bump to force a re-download. */
  build: string;
  /** File name under the tiles base. */
  file: string;
  /** Approximate size, shown before an offline download. */
  sizeBytes?: number;
  /** Country outline (GeoJSON Polygon/MultiPolygon) under /map-assets/regions/; everything outside is masked. */
  border: string;
};

const TILES_BASE = (process.env.NEXT_PUBLIC_MAP_TILES_BASE ?? "/map-assets/tiles").replace(/\/$/, "");

export const MAP_REGIONS: MapRegion[] = [
  {
    id: "mn",
    name: { mn: "Монгол", en: "Mongolia" },
    bounds: [87.7, 41.5, 119.95, 52.2],
    center: [103.8, 46.9],
    zoom: 4.6,
    minZoom: 3.5,
    dataMaxZoom: 12,
    build: "20261214",
    file: "mn-20261214.pmtiles",
    sizeBytes: 26_922_049,
    border: "mn.geojson",
  },
];

export const DEFAULT_REGION_ID = "mn";

export function getRegion(id: string = DEFAULT_REGION_ID): MapRegion {
  return MAP_REGIONS.find((r) => r.id === id) ?? MAP_REGIONS[0];
}

/** Absolute URL of a region's tile file (pmtiles needs an absolute URL). */
export function regionTilesUrl(region: MapRegion): string {
  const url = `${TILES_BASE}/${region.file}`;
  if (/^https?:\/\//.test(url) || typeof window === "undefined") return url;
  return new URL(url, window.location.origin).toString();
}

export function regionContains(region: MapRegion, lng: number, lat: number): boolean {
  const [w, s, e, n] = region.bounds;
  return lng >= w && lng <= e && lat >= s && lat <= n;
}

export function regionBorderUrl(region: MapRegion): string {
  return `/map-assets/regions/${region.border}`;
}

/**
 * Panning limit. Generous on purpose: a tall phone screen showing the whole
 * country needs room above and below it, and the mask hides what's outside.
 */
export function regionPanBounds(region: MapRegion, pad = 10): LngLatBounds {
  const [w, s, e, n] = region.bounds;
  return [w - pad, Math.max(-85, s - pad), e + pad, Math.min(85, n + pad)];
}
