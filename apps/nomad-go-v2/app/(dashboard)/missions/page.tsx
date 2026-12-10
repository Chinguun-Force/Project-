"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  getMissionsAction,
  getToursForMissionAction,
  getCompletedMissionIdsAction,
  completeMissionAction,
  notifyMissionRadiusEnteredAction,
  notifyQuestsIntroAction,
} from "@/app/actions/gameActions";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useMissionDwell, MISSION_DWELL_MS } from "@/hooks/useMissionDwell";
import { formatDistanceKm } from "@/lib/quest/haversine";
import { useUserStats } from "@/hooks/useUserStats";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronDown, ChevronRight, ChevronUp, MapPin, Navigation, Route, Timer } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import FloatingGains from "@/components/FloatingGains";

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

  /** Only the 5 closest sights are shown; dwell tracking still covers every sight. */
  const nearestMissions = useMemo(
    () =>
      [...incompleteMissions]
        .sort(
          (a, b) =>
            (distances[a.id] ?? Number.POSITIVE_INFINITY) -
            (distances[b.id] ?? Number.POSITIVE_INFINITY),
        )
        .slice(0, NEAREST_COUNT),
    [incompleteMissions, distances],
  );
  const hasLocation = Object.keys(distances).length > 0;

  useEffect(() => {
    async function loadMissions() {
      try {
        setLoading(true);
        const data = await getMissionsAction();
        setMissions(data || []);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setApiError(message);
      } finally {
        setLoading(false);
      }
    }
    loadMissions();
  }, []);

  useEffect(() => {
    if (!userStats?.id) return;
    getCompletedMissionIdsAction(userStats.id)
      .then((ids) => setCompletedIds(new Set(ids)))
      .catch(() => setCompletedIds(new Set()));
  }, [userStats?.id]);

  const handleMissionComplete = useCallback(
    async (missionId: string) => {
      const userId = userStats?.id;
      if (!userId) return;

      const mission = missions.find((m) => m.id === missionId);
      const xpReward = Number(mission?.xp_reward ?? 0);

      // Optimistic: hide immediately + dopamine feedback.
      setCompletedIds((prev) => new Set(prev).add(missionId));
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

      try {
        const result = await completeMissionAction(userId, missionId);
        if (result.success || result.alreadyCompleted) {
          await refreshStats();
        } else {
          toast.error(result.error ?? "Could not sync mission completion.");
        }
      } catch {
        toast.info("Mission saved — XP will sync when you're back online.");
      }
    },
    [userStats?.id, missions, refreshStats]
  );

  const handleMissionEnter = useCallback(
    async (missionId: string) => {
      const userId = userStats?.id;
      if (!userId) return;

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
    [userStats?.id],
  );

  const { progress } = useMissionDwell({
    missions: incompleteMissions,
    distances,
    completedIds,
    storageNamespace: userStats?.id,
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
        {hasLocation && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-nomad-lime/10 px-2.5 py-1 text-xs font-medium text-nomad-lime">
            <Navigation className="h-3 w-3" /> {NEAREST_COUNT} nearest
          </span>
        )}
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
                    <span className="block truncate font-semibold">{mission.title}</span>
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
    </div>
  );
}
