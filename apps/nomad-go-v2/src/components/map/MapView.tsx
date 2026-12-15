"use client";

import { useEffect, useRef } from "react";
import {
  addProtocol,
  getVersion,
  GeolocateControl,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import { Protocol } from "pmtiles";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { buildBasemapStyle, mapLabelLang } from "@/lib/map/style";
import { regionBorderUrl, regionContains, regionPanBounds, regionTilesUrl, type MapRegion } from "@/lib/map/regions";

export type MapMission = {
  id: string;
  title: string;
  latitude: number | null;
  longitude: number | null;
  xp_reward?: number | null;
};

type Props = {
  region: MapRegion;
  missions: MapMission[];
  completedIds: Set<string>;
  onMissionClick?: (missionId: string) => void;
  lang?: string;
};

const MISSIONS_SOURCE = "missions";
const MASK_SOURCE = "region-mask";

/**
 * Whole world minus the country: one polygon whose holes are the country's
 * outer rings, so only the country stays visible.
 */
function outsideMask(border: Feature<Polygon | MultiPolygon>): Feature<Polygon> {
  const world: Position[] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  const g = border.geometry;
  const outerRings = g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [world, ...outerRings] } };
}

// pmtiles:// must be registered once per page, not once per map.
let pmtilesRegistered = false;
function ensurePmtilesProtocol() {
  if (pmtilesRegistered) return;
  // Worker copied to public/ by scripts/copy-maplibre-worker.mjs (Turbopack can't bundle it).
  setWorkerUrl(`${window.location.origin}/map-assets/maplibre/maplibre-gl-worker.mjs?v=${getVersion()}`);
  const protocol = new Protocol();
  addProtocol("pmtiles", protocol.tile);
  pmtilesRegistered = true;
}

function missionsGeoJSON(missions: MapMission[], completedIds: Set<string>): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: missions
      .filter((m) => typeof m.latitude === "number" && typeof m.longitude === "number")
      .map((m) => ({
        type: "Feature",
        id: m.id,
        geometry: { type: "Point", coordinates: [m.longitude as number, m.latitude as number] },
        properties: {
          id: m.id,
          title: m.title,
          xp: m.xp_reward ?? 0,
          completed: completedIds.has(m.id),
        },
      })),
  };
}

export default function MapView({ region, missions, completedIds, onMissionClick, lang }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const clickRef = useRef(onMissionClick);
  clickRef.current = onMissionClick;
  // Only this region's missions (others would float over the mask).
  const regionMissions = missions.filter(
    (m) => m.latitude != null && m.longitude != null && regionContains(region, m.longitude, m.latitude),
  );
  const dataRef = useRef(missionsGeoJSON(regionMissions, completedIds));
  dataRef.current = missionsGeoJSON(regionMissions, completedIds);

  // Create the map once per region.
  useEffect(() => {
    if (!containerRef.current) return;
    ensurePmtilesProtocol();

    const map = new MapLibreMap({
      container: containerRef.current,
      style: buildBasemapStyle({
        origin: window.location.origin,
        tilesUrl: regionTilesUrl(region),
        lang: mapLabelLang(lang),
      }),
      // Fit the whole country on any screen size.
      bounds: region.bounds,
      fitBoundsOptions: { padding: 16 },
      minZoom: region.minZoom,
      maxZoom: region.dataMaxZoom + 3,
      maxBounds: regionPanBounds(region),
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(
      new GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
        fitBoundsOptions: { maxZoom: 13 },
      }),
      "top-right",
    );
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");

    map.on("load", () => {
      // Mask everything outside the country (above all basemap layers, below mission pins).
      void fetch(regionBorderUrl(region))
        .then((r) => (r.ok ? (r.json() as Promise<Feature<Polygon | MultiPolygon>>) : null))
        .then((border) => {
          if (!border || mapRef.current !== map) return;
          const before = map.getLayer("missions-glow") ? "missions-glow" : undefined;
          map.addSource(MASK_SOURCE, { type: "geojson", data: outsideMask(border) });
          map.addLayer({ id: "region-mask", type: "fill", source: MASK_SOURCE, paint: { "fill-color": "#0B101B" } }, before);
          map.addSource(`${MASK_SOURCE}-border`, { type: "geojson", data: border });
          map.addLayer(
            {
              id: "region-border-glow",
              type: "line",
              source: `${MASK_SOURCE}-border`,
              paint: { "line-color": "#5CC8FF", "line-opacity": 0.25, "line-width": 6, "line-blur": 4 },
            },
            before,
          );
          map.addLayer(
            {
              id: "region-border",
              type: "line",
              source: `${MASK_SOURCE}-border`,
              paint: { "line-color": "#5CC8FF", "line-opacity": 0.8, "line-width": 1.2 },
            },
            before,
          );
        })
        .catch(() => {
          /* offline without the border cached: the full extract stays visible */
        });

      map.addSource(MISSIONS_SOURCE, { type: "geojson", data: dataRef.current });

      // Soft glow under open missions.
      map.addLayer({
        id: "missions-glow",
        type: "circle",
        source: MISSIONS_SOURCE,
        filter: ["!", ["get", "completed"]],
        paint: {
          "circle-color": "#B6F36A",
          "circle-opacity": 0.18,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 10, 12, 22],
          "circle-blur": 0.6,
        },
      });
      map.addLayer({
        id: "missions-dot",
        type: "circle",
        source: MISSIONS_SOURCE,
        paint: {
          "circle-color": ["case", ["get", "completed"], "#5CC8FF", "#B6F36A"],
          "circle-opacity": ["case", ["get", "completed"], 0.55, 1],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 5, 12, 9],
          "circle-stroke-color": "#0E1320",
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "missions-label",
        type: "symbol",
        source: MISSIONS_SOURCE,
        minzoom: 7,
        layout: {
          "text-field": ["get", "title"],
          "text-font": ["Noto Sans Medium"],
          "text-size": 12,
          "text-offset": [0, 1.2],
          "text-anchor": "top",
          "text-max-width": 10,
          "text-optional": true,
        },
        paint: {
          "text-color": ["case", ["get", "completed"], "#8C9AB3", "#EAF0FA"],
          "text-halo-color": "#0E1320",
          "text-halo-width": 1.5,
        },
      });

      for (const layer of ["missions-dot", "missions-label"]) {
        map.on("click", layer, (e: MapLayerMouseEvent) => {
          const id = e.features?.[0]?.properties?.id;
          if (typeof id === "string") clickRef.current?.(id);
        });
        map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // Map is rebuilt only when the region or label language changes.
  }, [region, lang]);

  // Keep mission pins in sync without rebuilding the map.
  useEffect(() => {
    const source = mapRef.current?.getSource(MISSIONS_SOURCE) as GeoJSONSource | undefined;
    source?.setData(dataRef.current);
  }, [missions, completedIds]);

  // MapLibre's own CSS sets `.maplibregl-map { position: relative }`, so the map
  // div fills an absolutely positioned wrapper instead of being absolute itself.
  return (
    <div className="nomad-map absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
