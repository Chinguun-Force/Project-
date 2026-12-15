/**
 * Offline region packs.
 *
 * The whole PMTiles file of a region is stored in Cache Storage
 * ("map-packs") as one full 200 response. The service worker (app/sw.ts)
 * answers the map's HTTP Range requests from that copy with
 * RangeRequestsPlugin, so the map works with no signal. Glyphs and sprites
 * go into "map-assets".
 */
import { offlineAssetUrls } from "./style";
import { regionBorderUrl, regionTilesUrl, type MapRegion } from "./regions";

export const MAP_PACK_CACHE = "map-packs";
export const MAP_ASSET_CACHE = "map-assets";

export type PackProgress = { loaded: number; total: number | null };

function cachesAvailable(): boolean {
  return typeof window !== "undefined" && "caches" in window;
}

export async function isRegionPackCached(region: MapRegion): Promise<boolean> {
  if (!cachesAvailable()) return false;
  const cache = await caches.open(MAP_PACK_CACHE);
  return Boolean(await cache.match(regionTilesUrl(region)));
}

/** Whether the tile file exists on the server (or offline copy). */
export async function isRegionPackAvailable(region: MapRegion): Promise<boolean> {
  if (await isRegionPackCached(region)) return true;
  try {
    const res = await fetch(regionTilesUrl(region), { headers: { Range: "bytes=0-126" } });
    return res.ok;
  } catch {
    return false;
  }
}

export async function downloadRegionPack(
  region: MapRegion,
  onProgress?: (p: PackProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!cachesAvailable()) throw new Error("Cache Storage is not available in this browser");

  // Ask the browser not to evict the pack under storage pressure.
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* best effort */
  }

  const url = regionTilesUrl(region);
  const res = await fetch(url, { cache: "no-store", signal });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);

  const totalHeader = Number(res.headers.get("content-length"));
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress?.({ loaded, total });
  }

  const blob = new Blob(chunks as BlobPart[], { type: "application/octet-stream" });
  const packCache = await caches.open(MAP_PACK_CACHE);
  // Drop older builds of this region before storing the new one.
  for (const req of await packCache.keys()) {
    if (req.url !== url && req.url.includes(`/${region.id}-`)) await packCache.delete(req);
  }
  await packCache.put(
    url,
    new Response(blob, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(blob.size),
        "Accept-Ranges": "bytes",
      },
    }),
  );

  const assetCache = await caches.open(MAP_ASSET_CACHE);
  await Promise.all(
    [...offlineAssetUrls(window.location.origin), new URL(regionBorderUrl(region), window.location.origin).toString()].map(async (u) => {
      if (await assetCache.match(u)) return;
      try {
        const r = await fetch(u);
        if (r.ok) await assetCache.put(u, r);
      } catch {
        /* a missing glyph range only hides some labels */
      }
    }),
  );
}

export async function deleteRegionPack(region: MapRegion): Promise<void> {
  if (!cachesAvailable()) return;
  const cache = await caches.open(MAP_PACK_CACHE);
  await cache.delete(regionTilesUrl(region));
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n >= 100 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
