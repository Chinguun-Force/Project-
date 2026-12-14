"use client";
import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getQuestsAction, getMissionsAction } from "@/app/actions/gameActions";
import { submitQuestOffline } from "@/lib/offline/submitQuest";
import { createClient } from "@/utils/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserStats } from "@/hooks/useUserStats";
import { useGeolocation, MissionLocation } from "@/hooks/useGeolocation";
import QuestCard from "@/components/QuestCard";
import {
  buildQuestExecutionConfig,
  isExecutableQuestType,
} from "@/lib/quest/questTypeMap";
import type { QuestExecutionConfig } from "@/types/questExecution";
import RankCalibration from "@/components/RankCalibration";
import FloatingGains from "@/components/FloatingGains";
import {
  computeOptimisticRewards,
  DEFAULT_QUEST_XP_REWARD,
  getMongolianRank,
  levelPointMultiplier,
} from "@/lib/gamification";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MapPin,
  Search,
  Filter,
  Globe,
  Calendar,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { withTimeout } from "@/lib/offline/withTimeout";
import { getOfflineCache, listPendingSubmissions, setOfflineCache } from "@/lib/offline/idb";

interface Quest {
  id: string;
  title: string;
  description: string;
  basePoints: number;
  logicType: string;
  category: string;
  imageUrl: string;
  isCompleted: boolean;
  isCasual: boolean;
  missionId: string | null;
  baseXp: number;
  executionConfig: QuestExecutionConfig | null;
}

export default function Quests() {
  const { user } = useAuth();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { userStats, refreshStats } = useUserStats();
  const supabase = createClient();

  const [quests, setQuests] = useState<Quest[]>([]);
  const [missions, setMissions] = useState<MissionLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const { activeMissionId } = useGeolocation(missions);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [logicFilter, setLogicFilter] = useState<string>("all");

  const [showCalibration, setShowCalibration] = useState(false);
  const [calibrationData, setCalibrationData] = useState<{
    oldRank: string;
    newRank: string;
    newLevel: number;
    newMultiplier: number;
  } | null>(null);

  const [floatingGains, setFloatingGains] = useState<{
    xp: number;
    points: number;
  } | null>(null);

  useEffect(() => {
    const fetchQuestsAndMissions = async () => {
      if (!userStats?.id) return;
      setIsLoading(true);

      const viewKey = `quests-view:${userStats.id}`;
      const loadAll = () =>
        Promise.all([
          getQuestsAction(),
          getMissionsAction(),
          supabase.from("user_quests").select("quest_id").eq("user_id", userStats.id),
          supabase.from("quest_data").select("*"),
        ]);
      let fetched: Awaited<ReturnType<typeof loadAll>>;
      try {
        fetched = await withTimeout(loadAll(), 15000);
        if (fetched[2].error || fetched[3].error) throw new Error("Supabase unreachable");
      } catch {
        // Offline: show the quest board saved on the last online visit, with
        // quests completed offline (still waiting to sync) already ticked.
        const cached = await getOfflineCache<{ missions: typeof missions; quests: typeof quests }>(viewKey).catch(() => null);
        const pendingIds = new Set(
          (await listPendingSubmissions().catch(() => [])).map((p) => p.questId),
        );
        if (cached) {
          setMissions(cached.missions);
          setQuests(cached.quests.map((q) => (pendingIds.has(q.id) ? { ...q, isCompleted: true } : q)));
        }
        setIsLoading(false);
        return;
      }
      const [rawQuests, rawMissions, userQuestsRes, questDataRes] = fetched;

      const completedIds = new Set(userQuestsRes.data?.map((uq) => uq.quest_id) || []);
      const questDataByQuestId = new Map(
        (questDataRes.data ?? []).map((row) => [row.quest_id as string, row])
      );

      const sessionMissions = rawMissions.filter((m) => !m.session_id);
      const missionById = new Map(sessionMissions.map((m) => [m.id, m]));
      const availableQuests = rawQuests.filter(
        (q) => q.status === "available" && (!q.session_id || q.is_casual !== false),
      );

      const nextMissions = (
        sessionMissions.map((m) => ({
          id: m.id,
          latitude: m.latitude,
          longitude: m.longitude,
          radiusMeters: m.radius_meters || 50,
        }))
      );

      setMissions(nextMissions);

      const nextQuests = (
        availableQuests.map((q) => {
          const questType = q.type || "manual";
          const mission = q.mission_id ? missionById.get(q.mission_id) : null;
          const executionConfig = isExecutableQuestType(questType)
            ? buildQuestExecutionConfig(
                questType,
                questDataByQuestId.get(q.id),
                mission
                  ? {
                      latitude: mission.latitude,
                      longitude: mission.longitude,
                      radiusMeters: mission.radius_meters || 50,
                    }
                  : null
              )
            : null;

          return {
            id: q.id,
            title: q.title,
            description: q.description || "",
            baseXp: DEFAULT_QUEST_XP_REWARD,
            basePoints: q.point_reward || 50,
            logicType: questType,
            category: q.category || "global",
            imageUrl: q.image_url || "/quest-steppe.jpg",
            isCompleted: completedIds.has(q.id),
            isCasual: q.is_casual !== false,
            missionId: q.mission_id,
            executionConfig,
          };
        })
      );
      setQuests(nextQuests);
      void setOfflineCache(viewKey, { missions: nextMissions, quests: nextQuests }).catch(() => undefined);

      setIsLoading(false);
    };

    fetchQuestsAndMissions();
  }, [userStats?.id, supabase]);

  useEffect(() => {
    const onRefresh = () => refreshStats();
    window.addEventListener("nomad:stats-refresh", onRefresh);
    return () => window.removeEventListener("nomad:stats-refresh", onRefresh);
  }, [refreshStats]);

  const handleQuestComplete = async (
    questId: string,
    baseXp: number,
    basePoints: number,
    options?: { skipOfflineSubmit?: boolean }
  ) => {
    const userId = userStats?.id ?? user?.id;
    if (!userId) return;

    const currentLevel = userStats?.level ?? 1;
    const oldRank = getMongolianRank(currentLevel);
    const { finalXpReward, finalPointReward } = computeOptimisticRewards(
      baseXp,
      basePoints,
      currentLevel
    );

    // 1. Instant tactile feedback (before server round-trip)
    setFloatingGains({ xp: finalXpReward, points: finalPointReward });
    setQuests((prev) =>
      prev.map((q) => (q.id === questId ? { ...q, isCompleted: true } : q))
    );

    startTransition(async () => {
      const roomId =
        (user?.user_metadata?.room_id as string | undefined) ?? null;

      if (options?.skipOfflineSubmit) {
        const { SyncManager } = await import("@/lib/offline/syncManager");
        const result = await SyncManager.flushPending();
        if (result.successIds.length > 0) {
          await refreshStats();
          router.refresh();
        } else if (!navigator.onLine) {
          toast.info("Saved offline — rewards sync when you're back online.");
        }
        return;
      }

      const { synced, error } = await submitQuestOffline(userId, questId, {
        roomId,
      });

      if (synced) {
        await refreshStats();
        const statsRes = await supabase
          .from("users")
          .select("level")
          .eq("id", userId)
          .single();
        const newLevel = Number(statsRes.data?.level ?? currentLevel);
        if (newLevel > currentLevel) {
          setCalibrationData({
            oldRank,
            newRank: getMongolianRank(newLevel),
            newLevel,
            newMultiplier: levelPointMultiplier(newLevel),
          });
          setShowCalibration(true);
        }
        router.refresh();
      } else if (!error) {
        toast.info("Saved offline — rewards sync when you're back online.");
      } else {
        toast.error(error ?? "Could not complete quest.");
        setQuests((prev) =>
          prev.map((q) => (q.id === questId ? { ...q, isCompleted: false } : q))
        );
      }
    });
  };

  const handleCalibrationComplete = () => {
    setShowCalibration(false);
    setCalibrationData(null);
  };

  const filteredQuests = quests?.map((q) => {
    let isVisible = true;

    if (!q.isCasual) {
      if (q.missionId !== activeMissionId) {
        isVisible = false;
      }
    }

    const matchesSearch =
      search === "" ||
      q.title.toLowerCase().includes(search.toLowerCase()) ||
      (q.description?.toLowerCase().includes(search.toLowerCase()) ?? false);

    const matchesCategory = categoryFilter === "all" || q.category === categoryFilter;
    const matchesLogic = logicFilter === "all" || q.logicType === logicFilter;

    if (!matchesSearch || !matchesCategory || !matchesLogic || q.isCompleted) {
      isVisible = false;
    }

    return { ...q, isVisible };
  });

  const visibleCount = filteredQuests.filter((q) => q.isVisible).length;

  return (
    <div className="relative">
      {showCalibration && calibrationData && (
        <RankCalibration
          oldRank={calibrationData.oldRank}
          newRank={calibrationData.newRank}
          newLevel={calibrationData.newLevel}
          newMultiplier={calibrationData.newMultiplier}
          onComplete={handleCalibrationComplete}
        />
      )}
      {floatingGains && (
        <FloatingGains
          xpGained={floatingGains.xp}
          pointsGained={floatingGains.points}
        />
      )}

      <div className="mx-auto w-full max-w-md px-4 pb-8 pt-4 md:max-w-2xl">
        <h1 className="text-2xl font-bold">Quests</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {visibleCount} available{isPending ? " · syncing…" : ""} · earn Shagai on your journey
        </p>
        <div className="mt-4" />

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl bg-nomad-surface" />
            ))}
          </div>
        ) : (
          <div className="relative space-y-3">
            {filteredQuests?.map((quest) => (
              <div
                key={quest.id}
                className={`transition-all duration-500 ease-in-out origin-top ${
                  quest.isVisible
                    ? "opacity-100 scale-100 h-auto"
                    : "opacity-0 scale-95 h-0 overflow-hidden m-0 p-0 pointer-events-none absolute"
                }`}
              >
                <QuestCard
                  id={quest.id}
                  title={quest.title}
                  description={quest.description}
                  baseXp={quest.baseXp}
                  basePoints={quest.basePoints}
                  logicType={quest.logicType}
                  category={quest.category}
                  imageUrl={quest.imageUrl}
                  executionConfig={quest.executionConfig}
                  roomId={(user?.user_metadata?.room_id as string | undefined) ?? ""}
                  userId={userStats?.id ?? user?.id ?? null}
                  onComplete={({ baseXp, basePoints }) =>
                    handleQuestComplete(quest.id, baseXp, basePoints)
                  }
                  onExecutionComplete={({ baseXp, basePoints }) =>
                    handleQuestComplete(quest.id, baseXp, basePoints, {
                      skipOfflineSubmit: true,
                    })
                  }
                />
              </div>
            ))}
          </div>
        )}

        {visibleCount === 0 && !isLoading && (
          <div className="text-center py-16 bg-nomad-surface/20 rounded-2xl border border-nomad-line/50">
            <MapPin className="w-12 h-12 text-nomad-surface mx-auto mb-4" />
            <p className="text-lg text-white mb-2">No active quests found</p>
            <p className="text-sm text-nomad-muted">
              Get closer to a mission location or check your filters!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
