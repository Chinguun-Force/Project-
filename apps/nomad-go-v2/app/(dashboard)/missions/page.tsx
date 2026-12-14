"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  getMissionsAction,
  getToursForMissionAction,
  getCompletedMissionIdsAction,
  notifyMissionRadiusEnteredAction,
  notifyQuestsIntroAction,
} from "@/app/actions/gameActions";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useMissionDwell, MISSION_DWELL_MS } from "@/hooks/useMissionDwell";
import { formatDistanceKm } from "@/lib/quest/haversine";
import { useUserStats } from "@/hooks/useUserStats";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, ChevronDown, ChevronRight, ChevronUp, MapPin, Navigation, Route, Timer } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import FloatingGains from "@/components/FloatingGains";
import MissionDetailDrawer, { hasMissionStory } from "@/components/missions/MissionDetailDrawer";
import { useAuth } from "@/hooks/useAuth";
import {
  flushPendingMissionCompletions,
  queueMissionCompletion,
  readCachedCompletedIds,
  readCachedMissions,
  readPendingCompletions,
  warmMissionImages,
  withTimeout,
  writeCachedCompletedIds,
  writeCachedMissions,
} from "@/lib/offline/missionOffline";

type TourSuggestion = {
  tripTemplates: {
    type: "trip";
    id: string;
    name: string;
    description?: string | null;
    companyName?: string | null;
  }[];
};

const NEAREST_COUNT = 5;

export default function MissionsModule() {
  const { userStats, refreshStats } = useUserStats();
  const [missions, setMissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [toursByMission, setToursByMission] = useState<Record<string, TourSuggestion>>({});
  const [loadingToursId, setLoadingToursId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [floatingXp, setFloatingXp] = useState<number | null>(null);
  const [detailMissionId, setDetailMissionId] = useState<string | null>(null);
  const { user: authUser } = useAuth();
  // Auth user id works offline even before stats load.
  const userId: string | undefined = userStats?.id ?? authUser?.id;
  const completedIdsRef = useRef(completedIds);
  completedIdsRef.current = completedIds;
  // "all" lets travellers read about sights before they get there (nearest-5 hides far-away ones).
  // TEMP (demo): nearest-5 filter is disabled — every sight is listed, sorted by distance.
  // To restore: uncomment this state, the .slice() below and the toggle in the header.
  // const [listMode, setListMode] = useState<"nearest" | "all">("nearest");

  const incompleteMissions = useMemo(
    () => missions.filter((m) => !completedIds.has(m.id)),
    [missions, completedIds],
  );

  const missionLocations = useMemo(
    () =>
      incompleteMissions.map((m) => ({
        id: m.id,
        latitude: m.latitude,
        longitude: m.longitude,
        radiusMeters: m.radius_meters ?? 50,
      })),
    [incompleteMissions],
  );

  const { distances, error: locationError } = useGeolocation(missionLocations);

  /** All sights sorted by distance (nearest-5 limit temporarily off); dwell tracking covers every sight. */
  const nearestMissions = useMemo(
    () =>
      [...incompleteMissions]
        .sort(
          (a, b) =>
            (distances[a.id] ?? Number.POSITIVE_INFINITY) -
            (distances[b.id] ?? Number.POSITIVE_INFINITY),
        ),
        // TEMP (demo): .slice(0, listMode === "all" ? undefined : NEAREST_COUNT),
    [incompleteMissions, distances],
  );
  const hasLocation = Object.keys(distances).length > 0;

  // Offline-first: show the cached list at once, then refresh from the server.
  useEffect(() => {
    let cancelled = false;
    async function loadMissions() {
      setLoading(true);
      const cached = await readCachedMissions<any>();
      if (!cancelled && cached && cached.items.length > 0) {
        setMissions(cached.items);
        setLoading(false);
      }
      try {
        const data = await withTimeout(getMissionsAction(), 12000);
        if (cancelled) return;
        if (data && data.length > 0) {
          setMissions(data);
          setApiError(null);
          void writeCachedMissions(data);
          void warmMissionImages(data.map((m: any) => m.image_url).filter(Boolean));
        } else if (!cached) {
          setMissions([]);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        if (!cached) {
          const message = err instanceof Error ? err.message : "Unknown error";
          setApiError(message);
        }
        // With a cached list we stay quiet: the user is simply offline.
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadMissions();
    return () => {
      cancelled = true;
    };
  }, []);

  // Completed sights = server list ∪ cached list ∪ completions still waiting to sync.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const merge = (ids: Iterable<string>) =>
      setCompletedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });

    (async () => {
      const [cachedIds, pending] = await Promise.all([
        readCachedCompletedIds(userId),
        readPendingCompletions(userId),
      ]);
      if (cancelled) return;
      merge([...cachedIds, ...pending.map((p) => p.missionId)]);

      try {
        const serverIds = await withTimeout(getCompletedMissionIdsAction(userId), 12000);
        if (cancelled) return;
        void writeCachedCompletedIds(userId, serverIds);
        merge(serverIds);
      } catch {
        // Offline — cached + pending ids are already shown.
      }

      if (pending.length > 0 && navigator.onLine) {
        const { synced } = await flushPendingMissionCompletions(userId);
        if (!cancelled && synced.length > 0) await refreshStats();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, refreshStats]);

  // Retry queued completions as soon as the signal comes back.
  useEffect(() => {
    if (!userId) return;
    const onOnline = async () => {
      const { synced } = await flushPendingMissionCompletions(userId);
      if (synced.length > 0) {
        void writeCachedCompletedIds(userId, [...completedIdsRef.current]);
        toast.success(
          `${synced.length} sight${synced.length > 1 ? "s" : ""} synced — XP added.`,
        );
        await refreshStats();
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [userId, refreshStats]);

  const handleMissionComplete = useCallback(
    async (missionId: string) => {
      if (!userId) return;

      const mission = missions.find((m) => m.id === missionId);
      const xpReward = Number(mission?.xp_reward ?? 0);

      // Record locally first so the completion survives no signal / app close.
      await queueMissionCompletion(userId, missionId).catch(() => undefined);

      // Optimistic: hide immediately + dopamine feedback.
      setCompletedIds((prev) => {
        const next = new Set(prev).add(missionId);
        void writeCachedCompletedIds(userId, [...next]);
        return next;
      });
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([100, 50, 100]);
      }
      if (xpReward > 0) {
        setFloatingXp(xpReward);
        setTimeout(() => setFloatingXp(null), 2500);
      }
      toast.success(
        `Mission complete! ${xpReward > 0 ? `+${xpReward} XP` : ""}`.trim()
      );

      if (!navigator.onLine) {
        toast.info("Saved on this phone — XP will be added when you're back online.");
        return;
      }
      const { synced } = await flushPendingMissionCompletions(userId);
      if (synced.includes(missionId)) {
        await refreshStats();
      } else {
        toast.info("Saved on this phone — XP will be added when the connection returns.");
      }
    },
    [userId, missions, refreshStats]
  );

  const handleMissionEnter = useCallback(
    async (missionId: string) => {
      if (!userId || !navigator.onLine) return;

      try {
        await notifyMissionRadiusEnteredAction(userId, missionId);

        const introKey = `nomad:quests-intro-push:${userId}`;
        if (typeof window !== "undefined" && !window.localStorage.getItem(introKey)) {
          window.localStorage.setItem(introKey, "1");
          await notifyQuestsIntroAction(userId);
        }
      } catch {
        // Best-effort push; dwell timer still runs in-app.
      }
    },
    [userId],
  );

  const { progress } = useMissionDwell({
    missions: incompleteMissions,
    distances,
    completedIds,
    storageNamespace: userId,
    onComplete: handleMissionComplete,
    onEnterRadius: handleMissionEnter,
  });

  const toggleTours = async (missionId: string) => {
    if (expandedId === missionId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(missionId);
    if (toursByMission[missionId]) return;

    setLoadingToursId(missionId);
    try {
      const data = await getToursForMissionAction(missionId);
      setToursByMission((prev) => ({ ...prev, [missionId]: data }));
    } catch {
      setToursByMission((prev) => ({
        ...prev,
        [missionId]: { tripTemplates: [] },
      }));
    } finally {
      setLoadingToursId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pt-4 md:max-w-2xl">
        <Skeleton className="mb-4 h-8 w-40 bg-nomad-surface" />
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[104px] rounded-2xl bg-nomad-surface" />
          ))}
        </div>
      </div>
    );
  }

  if (apiError) {
    return <div className="p-8 text-sm text-destructive">Could not load missions. {apiError}</div>;
  }

  const dwellMinutes = Math.round(MISSION_DWELL_MS / 60000);

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-8 pt-4 md:max-w-2xl">
      {floatingXp !== null && <FloatingGains xpGained={floatingXp} pointsGained={0} />}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Missions</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reach a sight and stay {dwellMinutes} minutes.
          </p>
        </div>
        {/* TEMP (demo): nearest / all toggle disabled while the nearest-5 filter is off.
        <div className="flex shrink-0 rounded-full border border-border bg-card p-0.5 text-xs font-medium">
          {(["nearest", "all"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setListMode(mode)}
              aria-pressed={listMode === mode}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                listMode === mode ? "bg-nomad-lime text-nomad-bg" : "text-muted-foreground"
              }`}
            >
              {mode === "nearest" ? (
                <>
                  <Navigation className="h-3 w-3" /> {NEAREST_COUNT} nearest
                </>
              ) : (
                "All sights"
              )}
            </button>
          ))}
        </div>
        */}
      </div>
      {!hasLocation && (
        <p className="mt-3 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          {locationError
            ? "Turn on location to see the sights closest to you."
            : "Finding sights near you…"}
        </p>
      )}

      {incompleteMissions.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {missions.length === 0 ? "No missions yet." : "All sights completed — great exploring!"}
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {nearestMissions.map((mission) => {
            const distance = distances[mission.id];
            const isInside = distance !== undefined && distance <= (mission.radius_meters || 50);
            const isExpanded = expandedId === mission.id;
            const tours = toursByMission[mission.id];
            const totalTours = tours?.tripTemplates.length ?? 0;
            const dwellPct = Math.round((progress[mission.id] ?? 0) * 100);
            const dwellSecondsLeft = Math.max(
              0,
              Math.ceil(((1 - (progress[mission.id] ?? 0)) * MISSION_DWELL_MS) / 1000),
            );

            return (
              <li
                key={mission.id}
                className={`overflow-hidden rounded-2xl border bg-card ${
                  isInside ? "border-nomad-lime/50" : "border-border"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleTours(mission.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-center gap-3 p-3 text-left transition-transform active:scale-[0.99]"
                >
                  {mission.image_url ? (
                    <img
                      src={mission.image_url}
                      alt=""
                      className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-nomad-line">
                      <MapPin className="h-6 w-6 text-muted-foreground" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">{mission.title}</span>
                      {hasMissionStory(mission) && (
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-nomad-sky" aria-label="Has history" />
                      )}
                    </span>
                    <span
                      className={`mt-1 flex items-center gap-1 text-sm ${
                        isInside ? "text-nomad-lime" : "text-muted-foreground"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {distance !== undefined ? formatDistanceKm(distance) : "Locating…"}
                    </span>
                    {(mission.xp_reward ?? 0) > 0 && (
                      <span className="mt-1.5 inline-block rounded-full bg-nomad-lime/15 px-2 py-0.5 text-xs font-semibold text-nomad-lime">
                        +{mission.xp_reward} XP
                      </span>
                    )}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>

                {isInside && (
                  <div className="mx-3 mb-3 rounded-xl border border-nomad-lime/30 bg-nomad-lime/5 p-3">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-nomad-lime">
                        <Timer className="h-3.5 w-3.5" /> You’re here — stay nearby
                      </span>
                      <span className="font-mono text-nomad-lime">
                        {Math.floor(dwellSecondsLeft / 60)}:{String(dwellSecondsLeft % 60).padStart(2, "0")}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-nomad-line">
                      <div
                        className="h-full origin-left rounded-full bg-nomad-lime transition-transform duration-500 ease-out"
                        style={{ transform: `scaleX(${dwellPct / 100})` }}
                      />
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="space-y-3 border-t border-border px-4 pb-4 pt-3">
                    {mission.description && (
                      <p className="text-sm text-muted-foreground">{mission.description}</p>
                    )}
                    {hasMissionStory(mission) && (
                      <button
                        type="button"
                        onClick={() => setDetailMissionId(mission.id)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-nomad-sky/15 px-3 py-2.5 text-sm font-semibold text-nomad-sky transition-transform active:scale-[0.99]"
                      >
                        <BookOpen className="h-4 w-4" /> Түүх ба баримтууд
                      </button>
                    )}
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Route className="h-3.5 w-3.5" /> Tours that visit
                    </p>
                    {loadingToursId === mission.id ? (
                      <div className="flex justify-center py-2">
                        <Spinner className="h-5 w-5 text-nomad-lime" />
                      </div>
                    ) : totalTours === 0 ? (
                      <p className="text-sm text-muted-foreground">No tours visit this sight yet.</p>
                    ) : (
                      tours?.tripTemplates.map((t) => (
                        <Link
                          key={t.id}
                          href={`/tours/${t.id}`}
                          className="flex items-center justify-between rounded-xl bg-background px-3 py-2.5 text-sm"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{t.name}</span>
                            {t.companyName && (
                              <span className="block text-xs text-muted-foreground">{t.companyName}</span>
                            )}
                          </span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </Link>
                      ))
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <MissionDetailDrawer
        mission={missions.find((m) => m.id === detailMissionId) ?? null}
        distanceLabel={
          detailMissionId && distances[detailMissionId] !== undefined
            ? formatDistanceKm(distances[detailMissionId])
            : null
        }
        onOpenChange={(open) => {
          if (!open) setDetailMissionId(null);
        }}
      />
    </div>
  );
}
