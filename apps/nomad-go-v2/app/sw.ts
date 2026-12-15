/// <reference no-default-lib="true" />
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * Nomad Go app-shell service worker (Serwist).
 *
 * Tuned for travel: hotel Wi-Fi that hangs (short network timeouts, then
 * cache), multi-day trips (pages kept 30 days, not 1), and mission photos
 * that must survive with no signal (CacheFirst, 60 days).
 *
 * Web Push stays in public/push-sw.js (separate scope) — do not handle
 * "push" here.
 */
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig, SerwistPlugin } from "serwist";
import {
  CacheableResponsePlugin,
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  RangeRequestsPlugin,
  Serwist,
} from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const DAY = 24 * 60 * 60;

/**
 * Never store a page that redirected somewhere else (e.g. /missions → /login
 * when a session expired): it would be served as "/missions" offline.
 */
const noRedirectsPlugin: SerwistPlugin = {
  cacheWillUpdate: async ({ request, response }) => {
    if (!response || response.status !== 200 || response.redirected) return null;
    const asked = new URL(request.url).pathname;
    const got = new URL(response.url || request.url).pathname;
    return asked === got ? response : null;
  },
};

const isPageRequest = (request: Request, url: URL, sameOrigin: boolean) =>
  sameOrigin &&
  request.method === "GET" &&
  request.headers.get("RSC") !== "1" &&
  !url.pathname.startsWith("/api/") &&
  !url.pathname.startsWith("/_next/") &&
  !url.pathname.startsWith("/serwist/") &&
  !/\.[a-z0-9]+$/i.test(url.pathname);

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Map region packs (PMTiles). A pack downloaded for offline is stored whole
    // (200) in "map-packs"; the map's Range requests are cut from that copy.
    // Not downloaded yet → Range requests go to the network (206s are not stored).
    {
      matcher: ({ url }) => url.pathname.endsWith(".pmtiles"),
      handler: new CacheFirst({
        cacheName: "map-packs",
        plugins: [new CacheableResponsePlugin({ statuses: [200] }), new RangeRequestsPlugin()],
      }),
    },
    // Map glyphs, sprites and the MapLibre worker (self-hosted under /map-assets).
    {
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && (url.pathname.startsWith("/map-assets/fonts/") || url.pathname.startsWith("/map-assets/sprites/") || url.pathname.startsWith("/map-assets/maplibre/") || url.pathname.startsWith("/map-assets/regions/")),
      handler: new CacheFirst({
        cacheName: "map-assets",
        plugins: [
          new CacheableResponsePlugin({ statuses: [200] }),
          new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 365 * DAY, purgeOnQuotaError: true }),
        ],
      }),
    },
    // Mission / quest photos in Supabase Storage: keep for the whole trip.
    {
      matcher: ({ url }) =>
        url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/storage/v1/object/public/"),
      handler: new CacheFirst({
        cacheName: "mission-images",
        plugins: [
          new CacheableResponsePlugin({ statuses: [0, 200] }),
          new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 60 * DAY, purgeOnQuotaError: true }),
        ],
      }),
    },
    // Supabase data/auth: always live, never cached by the worker (per-user data).
    {
      matcher: ({ url }) => url.hostname.endsWith(".supabase.co"),
      handler: new NetworkOnly(),
    },
    // App pages (HTML): network first, but give up after 4 s and use the copy.
    {
      matcher: ({ request, url, sameOrigin }) => isPageRequest(request, url, sameOrigin),
      handler: new NetworkFirst({
        cacheName: "pages-nav",
        networkTimeoutSeconds: 4,
        matchOptions: { ignoreVary: true },
        plugins: [
          noRedirectsPlugin,
          new ExpirationPlugin({ maxEntries: 48, maxAgeSeconds: 30 * DAY }),
        ],
      }),
    },
    // Client-side navigation payloads (React Server Components).
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && request.headers.get("RSC") === "1" && !url.pathname.startsWith("/api/"),
      handler: new NetworkFirst({
        cacheName: "pages-rsc",
        networkTimeoutSeconds: 4,
        plugins: [
          noRedirectsPlugin,
          new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 30 * DAY }),
        ],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
