// MapLibre 6 loads its web worker via `new URL(..., import.meta.url)`, which
// Turbopack does not bundle. Copy the worker into public/ and point MapLibre
// at it with setWorkerUrl() (see src/components/map/MapView.tsx).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("maplibre-gl/package.json"));
const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "map-assets", "maplibre");
mkdirSync(outDir, { recursive: true });
copyFileSync(join(pkgDir, "dist", "maplibre-gl-worker.mjs"), join(outDir, "maplibre-gl-worker.mjs"));
console.log("maplibre worker → public/map-assets/maplibre/");
