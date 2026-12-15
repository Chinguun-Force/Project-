/**
 * Upload a map region pack to Supabase Storage (bucket "map-tiles").
 *
 *   node scripts/upload-map-pack.mjs public/map-assets/tiles/mn-20261214.pmtiles
 *
 * File names carry the Protomaps build date, so a new build is a new object
 * and can be cached for a year. Then set in Vercel:
 *   NEXT_PUBLIC_MAP_TILES_BASE=<SUPABASE_URL>/storage/v1/object/public/map-tiles
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const file = process.argv[2];
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}
if (!file) {
  console.error("Usage: node scripts/upload-map-pack.mjs <file.pmtiles>");
  process.exit(1);
}

// Plain Storage REST call (no supabase-js: its realtime client needs Node 22+).
const name = path.basename(file);
const body = readFileSync(file);
const res = await fetch(`${url}/storage/v1/object/map-tiles/${encodeURIComponent(name)}`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${serviceKey}`,
    apikey: serviceKey,
    "Content-Type": "application/octet-stream",
    "Cache-Control": "max-age=31536000",
    "x-upsert": "true",
  },
  body,
});
if (!res.ok) {
  console.error(`Upload failed (${res.status}):`, await res.text());
  process.exit(1);
}
console.log(`Uploaded ${name} (${(body.length / 1024 / 1024).toFixed(1)} MB)`);
console.log(`Public URL: ${url}/storage/v1/object/public/map-tiles/${name}`);
