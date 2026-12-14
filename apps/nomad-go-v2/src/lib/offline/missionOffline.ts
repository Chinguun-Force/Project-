/**
 * Offline-first support for the Missions tab.
 *
 * - The mission list (with history, fun facts and swipe cards) is cached in
 *   IndexedDB so the tab opens instantly and works with no signal.
 * - Completing a sight while offline is queued here and retried until the
 *   server confirms it (completeMissionAction is idempotent per user+mission).
 * - Mission photos are fetched once while online so the service worker keeps
 *   a copy (see app/sw.ts, "mission-images" cache).
 */
import { getOfflineCache, setOfflineCache } from "@/lib/offline/idb";
import { completeMissionAction } from "@/app/actions/gameActions";
import { withTimeout } from "@/lib/offline/withTimeout";

export { withTimeout };

const MISSIONS_KEY = "missions:v1";
const completedKey = (userId: string) => `missions-completed:v1:${userId}`;
const pendingKey = (userId: string) => `missions-pending:v1:${userId}`;

export type PendingMissionCompletion = { missionId: string; queuedAt: string };

type CachedList<T> = { savedAt: string; items: T[] };

export async function readCachedMissions<T>(): Promise<{ items: T[]; savedAt: string } | null> {
  try {
    const cached = await getOfflineCache<CachedList<T>>(MISSIONS_KEY);
    return cached && Array.isArray(cached.items) ? cached : null;
  } catch {
    return null;
  }
}

export async function writeCachedMissions<T>(items: T[]): Promise<void> {
  try {
    await setOfflineCache(MISSIONS_KEY, { savedAt: new Date().toISOString(), items });
  } catch {
    // Private mode / storage full — the app still works online.
  }
}

export async function readCachedCompletedIds(userId: string): Promise<string[]> {
  try {
    return (await getOfflineCache<string[]>(completedKey(userId))) ?? [];
  } catch {
    return [];
  }
}

export async function writeCachedCompletedIds(userId: string, ids: string[]): Promise<void> {
  try {
    await setOfflineCache(completedKey(userId), ids);
  } catch {
    /* ignore */
  }
}

export async function readPendingCompletions(userId: string): Promise<PendingMissionCompletion[]> {
  try {
    return (await getOfflineCache<PendingMissionCompletion[]>(pendingKey(userId))) ?? [];
  } catch {
    return [];
  }
}

async function writePendingCompletions(userId: string, list: PendingMissionCompletion[]) {
  await setOfflineCache(pendingKey(userId), list);
}

/** Remember a completion locally before talking to the server, so it can't be lost. */
export async function queueMissionCompletion(userId: string, missionId: string): Promise<void> {
  const list = await readPendingCompletions(userId);
  if (list.some((p) => p.missionId === missionId)) return;
  list.push({ missionId, queuedAt: new Date().toISOString() });
  await writePendingCompletions(userId, list);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("nomad:mission-queue-changed"));
  }
}

let flushInFlight: Promise<{ synced: string[]; failed: string[] }> | null = null;

/**
 * Send queued completions to the server. A completion leaves the queue only
 * when the server confirms it (or says it was already recorded); network
 * failures keep it for the next attempt.
 */
export function flushPendingMissionCompletions(
  userId: string,
): Promise<{ synced: string[]; failed: string[] }> {
  if (flushInFlight) return flushInFlight;
  flushInFlight = (async () => {
    const synced: string[] = [];
    const failed: string[] = [];
    const list = await readPendingCompletions(userId);
    for (const item of list) {
      try {
        const result = await withTimeout(completeMissionAction(userId, item.missionId), 15000);
        if (result.success || result.alreadyCompleted) {
          synced.push(item.missionId);
        } else if (result.error === "Mission not found") {
          // Deleted sight — nothing to retry.
          synced.push(item.missionId);
        } else {
          failed.push(item.missionId);
        }
      } catch {
        failed.push(item.missionId);
        break; // Still offline — stop and retry later.
      }
    }
    if (synced.length > 0) {
      const remaining = (await readPendingCompletions(userId)).filter(
        (p) => !synced.includes(p.missionId),
      );
      await writePendingCompletions(userId, remaining);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("nomad:mission-queue-changed"));
      }
    }
    return { synced, failed };
  })().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}

const WARMED_KEY = "mission-images-warmed:v1";

/**
 * Download mission photos once so the service worker caches them. Runs a few
 * at a time and remembers which URLs are done, so later visits cost nothing.
 */
export async function warmMissionImages(urls: string[]): Promise<void> {
  if (typeof window === "undefined" || !navigator.onLine) return;
  if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) return;

  let warmed: string[] = [];
  try {
    warmed = (await getOfflineCache<string[]>(WARMED_KEY)) ?? [];
  } catch {
    /* ignore */
  }
  const done = new Set(warmed);
  const todo = [...new Set(urls.filter(Boolean))].filter((u) => !done.has(u));
  if (todo.length === 0) return;

  const queue = [...todo];
  const worker = async () => {
    while (queue.length > 0) {
      const url = queue.shift();
      if (!url) break;
      try {
        const res = await fetch(url, { mode: "cors", credentials: "omit" });
        if (res.ok) done.add(url);
      } catch {
        /* try again next visit */
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  try {
    await setOfflineCache(WARMED_KEY, [...done]);
  } catch {
    /* ignore */
  }
}
