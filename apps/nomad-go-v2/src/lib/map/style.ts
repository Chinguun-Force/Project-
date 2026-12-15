import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";
import { layers, namedFlavor, type Flavor } from "@protomaps/basemaps";

/** Self-hosted glyphs and sprites (public/map-assets) so labels work offline and in China. */
export const MAP_ASSETS_PATH = "/map-assets";
export const BASEMAP_SOURCE = "basemap";

/**
 * "Eternal blue sky" flavor: Protomaps' dark flavor recoloured to the
 * Nomad Go palette (night-sky navy land, deep blue water, muted steppe
 * greens, lime only for the biggest roads so mission pins stay the brightest
 * thing on the map).
 */
export function eternalBlueSkyFlavor(): Flavor {
  const dark = namedFlavor("dark");
  return {
    ...dark,
    background: "#0B101B",
    earth: "#0E1320",
    water: "#0C2338",
    ocean_label: "#5CC8FF",

    park_a: "#12201F",
    park_b: "#132421",
    wood_a: "#111D1C",
    wood_b: "#122019",
    scrub_a: "#131A22",
    scrub_b: "#131A22",
    sand: "#1A1C27",
    beach: "#1A1C27",
    glacier: "#1A2436",

    hospital: "#151B2A",
    industrial: "#141A27",
    school: "#151B2A",
    zoo: "#13201F",
    military: "#161A26",
    aerodrome: "#151C2C",
    runway: "#222D44",
    pedestrian: "#131A28",
    pier: "#172033",
    buildings: "#172033",

    other: "#1C2639",
    minor_service: "#1C2639",
    minor_a: "#222D44",
    minor_b: "#222D44",
    link: "#2A3752",
    major: "#2F3D5B",
    highway: "#4A6A3A",
    railway: "#3A4662",
    boundaries: "#5CC8FF",

    minor_casing: "#0E1320",
    minor_service_casing: "#0E1320",
    link_casing: "#0E1320",
    major_casing_early: "#0E1320",
    major_casing_late: "#0E1320",
    highway_casing_early: "#0E1320",
    highway_casing_late: "#0E1320",

    roads_label_minor: "#8C9AB3",
    roads_label_minor_halo: "#0E1320",
    roads_label_major: "#AAB6CC",
    roads_label_major_halo: "#0E1320",
    subplace_label: "#8C9AB3",
    subplace_label_halo: "#0E1320",
    city_label: "#EAF0FA",
    city_label_halo: "#0E1320",
    state_label: "#5CC8FF",
    state_label_halo: "#0E1320",
    country_label: "#8C9AB3",
    address_label: "#8C9AB3",
    address_label_halo: "#0E1320",

    regular: "Noto Sans Regular",
    bold: "Noto Sans Medium",
    italic: "Noto Sans Italic",
  };
}

/** Label language: Mongolian names first, English fallback (OSM `name:mn` → `name:en`). */
export function mapLabelLang(appLang: string | undefined): string {
  return appLang?.toLowerCase().startsWith("en") ? "en" : "mn";
}

export function buildBasemapStyle(opts: {
  origin: string;
  tilesUrl: string;
  lang: string;
}): StyleSpecification {
  const assets = `${opts.origin}${MAP_ASSETS_PATH}`;
  return {
    version: 8,
    glyphs: `${assets}/fonts/{fontstack}/{range}.pbf`,
    sprite: `${assets}/sprites/dark`,
    sources: {
      [BASEMAP_SOURCE]: {
        type: "vector",
        url: `pmtiles://${opts.tilesUrl}`,
        attribution:
          '<a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a> © <a href="https://openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
    },
    layers: singleLineLabels(layers(BASEMAP_SOURCE, eternalBlueSkyFlavor(), { lang: opts.lang }), opts.lang),
  };
}

/**
 * Protomaps labels show the local name on a second line when it differs from
 * the chosen language. In Mongolia that line is traditional Mongolian script,
 * which Noto Sans can't draw (it renders as boxes), and in China it is CJK.
 * Show one name instead: chosen language (for mn: a Cyrillic local name) → English → local.
 */
function singleLineLabels(list: LayerSpecification[], lang: string): LayerSpecification[] {
  const fallback: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name"]];
  // Protomaps has no `name:mn`; in Mongolia the local `name` is already Cyrillic.
  const name: ExpressionSpecification =
    lang === "mn"
      ? ["case", ["has", "name:mn"], ["get", "name:mn"], ["==", ["get", "script"], "Cyrillic"], ["get", "name"], fallback]
      : ["coalesce", ["get", `name:${lang}`], fallback];
  return list.map((layer) => {
    if (layer.type !== "symbol") return layer;
    const field = layer.layout?.["text-field"];
    // Any label built from a name field (`name`, `name:xx`), not house numbers or road shields.
    if (!field || !/"name(:[a-z-]+)?"/.test(JSON.stringify(field))) return layer;
    return { ...layer, layout: { ...layer.layout, "text-field": name } };
  });
}

/** Glyph ranges labels need offline: Latin, Latin-1/Ext, Cyrillic, punctuation. */
export const OFFLINE_GLYPH_RANGES = ["0-255", "256-511", "1024-1279", "8192-8447"];
export const OFFLINE_FONTS = ["Noto Sans Regular", "Noto Sans Medium", "Noto Sans Italic"];

export function offlineAssetUrls(origin: string): string[] {
  const assets = `${origin}${MAP_ASSETS_PATH}`;
  const glyphs = OFFLINE_FONTS.flatMap((font) =>
    OFFLINE_GLYPH_RANGES.map((range) => `${assets}/fonts/${encodeURIComponent(font)}/${range}.pbf`),
  );
  const sprites = ["dark", "dark@2x"].flatMap((s) => [`${assets}/sprites/${s}.json`, `${assets}/sprites/${s}.png`]);
  return [...glyphs, ...sprites];
}
