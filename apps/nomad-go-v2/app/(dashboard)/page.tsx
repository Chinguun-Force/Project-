"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { motion } from "framer-motion";
import {
  Award,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Flame,
  Lock,
  MapPin,
  PlayCircle,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  getTouristActiveRoomAction,
  joinRoomByCodeAction,
  claimDailyCheckinAction,
  getUserProgressAction,
  completeRoomActivityAction,
  getLatestFinishedRoomAction,
} from "@/app/actions/gameActions";
import { RoomLeaderboardCard } from "@/components/expedition/RoomLeaderboard";
import { recapSeenKey } from "@/lib/expedition/recap";
import { getOfflineCache, setOfflineCache } from "@/lib/offline/idb";
import { withTimeout } from "@/lib/offline/withTimeout";
import { toast } from "sonner";

import {
  computeOptimisticRewards,
  getMongolianRank,
} from "@/lib/gamification";
import { getDailyStreak, hasCheckedInToday, recordDailyCheckin } from "@/lib/dailyStreak";
import { ShagaiIcon } from "@/components/ShagaiIcon";
import { LegacySessionMigrateBanner } from "@/components/LegacySessionMigrateBanner";
import { NomadBootScreen } from "@/components/NomadBootScreen";
import { useCelebrate } from "@/components/RewardCelebration";

export default function Dashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const utils = trpc.useUtils();
  const celebrate = useCelebrate();

  const [pageReady, setPageReady] = useState(false);
  const [activeExpedition, setActiveExpedition] = useState<any>(null);
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [completingStepId, setCompletingStepId] = useState<string | null>(null);
  const [viewDay, setViewDay] = useState<number | null>(null);
  const [finishedRoom, setFinishedRoom] = useState<{ roomId: string; title: string } | null>(null);

  // Optimistic UI State
  const [localXp, setLocalXp] = useState(0); // Total XP (optional, but keep for history if needed)
  const [localCurrentXp, setLocalCurrentXp] = useState(0);
  const [localLevel, setLocalLevel] = useState(1);
  const [localXpThreshold, setLocalXpThreshold] = useState(1000);
  const [localShagai, setLocalShagai] = useState(0);
  const [completedQuests, setCompletedQuests] = useState(0);
  const [streak, setStreak] = useState(0);
  const [isGlow, setIsGlow] = useState(false);
  const [floatingLabels, setFloatingLabels] = useState<{id: number, text: string}[]>([]);

  const loadActiveExpedition = async () => {
    if (!user?.id) return null;
    const roomId = user.user_metadata?.room_id as string | undefined;
    const activeKey = `room:active:${user.id}`;
    try {
      const data = await withTimeout(getTouristActiveRoomAction(user.id, roomId), 12000);
      setActiveExpedition(data);
      try {
        await setOfflineCache(activeKey, data ?? null);
        if (data) await setOfflineCache(`room:${data.id}`, data);
      } catch {
        /* IndexedDB optional */
      }
      return data;
    } catch {
      // Offline: keep showing the trip plan saved on the last online visit.
      const cached = await getOfflineCache<typeof activeExpedition>(activeKey).catch(() => null);
      if (cached) setActiveExpedition(cached);
      return cached;
    }
  };

  const applyProgress = (progress: Awaited<ReturnType<typeof getUserProgressAction>>) => {
    if (!progress) return;
    setLocalXp(progress.totalXp);
    setLocalCurrentXp(progress.currentXp);
    setLocalShagai(progress.pointsBalance);
    setLocalLevel(progress.level);
    setLocalXpThreshold(progress.xpThreshold);
    setCompletedQuests(progress.completedQuests);
  };

  /** Progress from the server, or the last saved copy when there is no signal. */
  const loadProgress = async (userId: string) => {
    const key = `progress:${userId}`;
    try {
      const progress = await withTimeout(getUserProgressAction(userId), 12000);
      if (progress) void setOfflineCache(key, progress).catch(() => undefined);
      return progress;
    } catch {
      return getOfflineCache<Awaited<ReturnType<typeof getUserProgressAction>>>(key).catch(() => null);
    }
  };

  useEffect(() => {
    if (!user?.id) {
      setPageReady(false);
      return;
    }

    let cancelled = false;
    setPageReady(false);

    (async () => {
      const [progress] = await Promise.all([
        loadProgress(user.id),
        loadActiveExpedition(),
      ]);

      if (cancelled) return;

      applyProgress(progress);
      setStreak(getDailyStreak(user.id));
      setPageReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.user_metadata?.room_id]);

  // Once the live itinerary is gone (room archived), offer the expedition recap —
  // and open it automatically the first time.
  useEffect(() => {
    if (!user?.id || !pageReady || activeExpedition) return;
    let cancelled = false;
    getLatestFinishedRoomAction()
      .then((room) => {
        if (cancelled || !room) return;
        setFinishedRoom(room);
        let seen = true;
        try {
          seen = localStorage.getItem(recapSeenKey(user.id, room.roomId)) === "1";
        } catch {
          /* storage optional */
        }
        if (!seen) router.push(`/expedition/${room.roomId}`);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user?.id, pageReady, activeExpedition, router]);

  useEffect(() => {
    if (!user?.id || !pageReady || isCheckingIn) return;
    void loadProgress(user.id).then(applyProgress);
  }, [user?.id, isCheckingIn, pageReady]);

  const triggerRewardAnimation = (xpReward: number, shagaiReward: number) => {
    // 1. Instantly trigger smooth optimistic UI increments
    setLocalXp(prev => prev + xpReward);
    
    // Quick optimistic math for level up
    setLocalCurrentXp(prev => {
      let newCurrent = prev + xpReward;
      let newThreshold = localXpThreshold;
      let newLevel = localLevel;
      while (newCurrent >= newThreshold) {
        newCurrent -= newThreshold;
        newLevel++;
        newThreshold += 500;
      }
      if (newLevel > localLevel) {
        setLocalLevel(newLevel);
        setLocalXpThreshold(newThreshold);
      }
      return newCurrent;
    });

    setLocalShagai(prev => prev + shagaiReward);
    setIsGlow(true);

    // 2. Spawn the custom floating text nodes (+XP, +Shagai) near the profile card
    const id = Date.now();
    setFloatingLabels(prev => [
      ...prev,
      { id: id + 1, text: `+${xpReward} XP` },
      { id: id + 2, text: `+${shagaiReward} Shagai` }
    ]);

    setTimeout(() => setIsGlow(false), 1500);
    setTimeout(() => {
      setFloatingLabels(prev => prev.filter(l => l.id !== id + 1 && l.id !== id + 2));
    }, 1500);
  };

  const handleDailyCheckIn = async () => {
    if (!user || isCheckingIn) return;
    setIsCheckingIn(true);
    
    const baseXp = 10;
    const basePoints = 5;
    const { finalXpReward, finalPointReward } = computeOptimisticRewards(
      baseXp,
      basePoints,
      localLevel
    );

    triggerRewardAnimation(finalXpReward, finalPointReward);

    const res = await claimDailyCheckinAction(user.id);
    if (res.success) {
      setStreak(recordDailyCheckin(user.id));
      celebrate({
        title: "Road Blessing received",
        sub: "May the eternal blue sky guide you",
        xp: res.finalXpReward ?? finalXpReward,
        points: res.finalPointReward ?? finalPointReward,
      });
      // Re-fetch native data in background to stay synced
      getUserProgressAction(user.id).then(data => {
        if (data) {
          setLocalXp(data.totalXp);
          setLocalCurrentXp(data.currentXp);
          setLocalShagai(data.pointsBalance);
          setLocalLevel(data.level);
          setLocalXpThreshold(data.xpThreshold);
        }
      });
      router.refresh();
    } else {
      toast.error("Could not tend the fire. Please try again.");
      // Rollback on failure
      getUserProgressAction(user.id).then(data => {
        if (data) {
          setLocalXp(data.totalXp);
          setLocalCurrentXp(data.currentXp);
          setLocalShagai(data.pointsBalance);
          setLocalLevel(data.level);
          setLocalXpThreshold(data.xpThreshold);
        }
      });
    }
    setIsCheckingIn(false);
  };

  const handleMissionStepComplete = async (step: {
    id: string;
    xp_reward?: number;
    status?: string;
  }) => {
    if (!user || completingStepId || step.status === "completed") return;
    const baseXp = step.xp_reward || 0;
    if (baseXp <= 0) return;

    setCompletingStepId(step.id);
    const { finalXpReward, finalPointReward } = computeOptimisticRewards(
      baseXp,
      0,
      localLevel
    );
    triggerRewardAnimation(finalXpReward, finalPointReward);

    const res = await completeRoomActivityAction(user.id, step.id);
    if (res.success) {
      getUserProgressAction(user.id).then((data) => {
        if (data) {
          setLocalXp(data.totalXp);
          setLocalCurrentXp(data.currentXp);
          setLocalShagai(data.pointsBalance);
          setLocalLevel(data.level);
          setLocalXpThreshold(data.xpThreshold);
        }
      });
      setActiveExpedition((prev: typeof activeExpedition) => {
        if (!prev?.journey_days) return prev;
        return {
          ...prev,
          journey_days: prev.journey_days.map((day: { journey_steps?: { id: string; status?: string; xp_reward?: number }[] }) => ({
            ...day,
            journey_steps: day.journey_steps?.map((s) =>
              s.id === step.id ? { ...s, status: "completed", xp_reward: 0 } : s
            ),
          })),
        };
      });
      router.refresh();
    } else {
      toast.error("Could not complete mission step.");
      getUserProgressAction(user.id).then((data) => {
        if (data) {
          setLocalXp(data.totalXp);
          setLocalCurrentXp(data.currentXp);
          setLocalShagai(data.pointsBalance);
          setLocalLevel(data.level);
          setLocalXpThreshold(data.xpThreshold);
        }
      });
    }
    setCompletingStepId(null);
  };

  if (!pageReady && user) {
    return (
      <NomadBootScreen
        message="Loading your expedition"
        submessage="Syncing XP, Shagai, and your live agenda…"
      />
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center animate-fade-in">
          <h1 className="text-3xl font-bold text-foreground mb-4">
            Welcome to <span className="text-nomad-lime">Nomad-Go</span>
          </h1>
          <button
            onClick={() => router.push("/login")}
            className="bg-nomad-lime text-nomad-bg font-semibold px-8 py-3 rounded-xl transition-all"
          >
            Begin Your Journey
          </button>
        </div>
      </div>
    );
  }

  const currentTotalXp = localXp;
  const currentLevelRelativeXp = localCurrentXp;
  const currentLevel = localLevel;
  const currentRank = getMongolianRank(currentLevel);
  const availablePoints = localShagai;
  
  // Progress Bar Logic
  const percentage = Math.min(100, Math.max(0, (currentLevelRelativeXp / localXpThreshold) * 100));

  // Current journey day (default to Day 1 for timeline)
  const handleJoinExpedition = async () => {
    if (!user || isJoining || !roomCodeInput.trim()) return;
    setIsJoining(true);
    const res = await joinRoomByCodeAction(roomCodeInput);
    setIsJoining(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("You joined the expedition!");
    setRoomCodeInput("");
    router.refresh();
    await loadActiveExpedition();
  };

  const itineraryDays: any[] = activeExpedition?.journey_days ?? [];
  const todayNumber: number = activeExpedition?.current_day ?? 1;
  const shownDayNumber = viewDay ?? todayNumber;
  const currentDay =
    itineraryDays.find((d) => d.day_number === shownDayNumber) ?? itineraryDays[0];
  const dayIndex = currentDay ? itineraryDays.indexOf(currentDay) : -1;
  const steps: any[] = currentDay?.journey_steps ?? [];
  const blessedToday = hasCheckedInToday(user.id);
  const displayName =
    user.user_metadata?.playerName || user.user_metadata?.full_name || user.email?.split("@")[0] || "Explorer";

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-8 pt-4 md:max-w-2xl">
      <LegacySessionMigrateBanner />

      {/* Greeting + XP */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-5">
        {floatingLabels.map((label, index) => (
          <div
            key={label.id}
            className={`absolute right-5 z-10 whitespace-nowrap text-sm font-bold animate-float-up ${
              label.text.includes("Shagai") ? "text-nomad-sky" : "text-nomad-lime"
            }`}
            style={{ top: index % 2 === 0 ? "1rem" : "2.25rem" }}
          >
            {label.text}
          </div>
        ))}
        <p className="text-sm text-muted-foreground">Sain baina uu,</p>
        <h1 className="truncate text-2xl font-bold tracking-tight">{displayName}</h1>
        <div className="mt-4 flex items-baseline justify-between text-xs">
          <span className="font-semibold text-nomad-lime">Level {currentLevel}</span>
          <span className="tabular-nums text-muted-foreground">
            {currentLevelRelativeXp.toLocaleString()}/{localXpThreshold.toLocaleString()} XP
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-nomad-line">
          <motion.div
            className="h-full origin-left rounded-full bg-nomad-lime"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: percentage / 100 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        </div>
      </section>

      {/* Stats */}
      <section className="mt-3 grid grid-cols-4 gap-2">
        {[
          { icon: Sparkles, label: "Level", value: String(currentLevel), tint: "text-nomad-lime" },
          { icon: Flame, label: "Streak", value: `${streak}d`, tint: "text-nomad-ember" },
          { icon: Trophy, label: "Quests", value: String(completedQuests), tint: "text-nomad-lime" },
          { icon: Award, label: "Rank", value: currentRank, tint: "text-nomad-sky" },
        ].map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => router.push(s.label === "Quests" ? "/quests" : "/profile")}
            className="flex flex-col items-center rounded-2xl border border-border bg-card px-1 py-3 text-center transition-transform active:scale-95"
          >
            <s.icon className={`h-4 w-4 ${s.tint}`} />
            <span className="mt-1.5 w-full truncate text-base font-bold leading-tight">{s.value}</span>
            <span className="text-[11px] text-muted-foreground">{s.label}</span>
          </button>
        ))}
      </section>

      {/* Road Blessing */}
      <button
        type="button"
        onClick={handleDailyCheckIn}
        disabled={isCheckingIn || blessedToday}
        className="mt-3 flex w-full items-center gap-4 rounded-2xl border border-border bg-card p-4 text-left transition-transform active:scale-[0.98] disabled:cursor-default"
      >
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
            blessedToday ? "bg-nomad-lime/15 text-nomad-lime" : "bg-nomad-ember/15 text-nomad-ember"
          }`}
        >
          {isCheckingIn ? (
            <Spinner className="h-5 w-5" />
          ) : blessedToday ? (
            <CheckCircle2 className="h-5 w-5" />
          ) : (
            <Flame className="h-5 w-5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Road Blessing</span>
          <span className="block text-sm text-muted-foreground">
            {blessedToday
              ? `Blessed today · ${streak}-day streak`
              : "Tap to tend your campfire · +10 XP, +5 Shagai"}
          </span>
        </span>
        {!blessedToday && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
      </button>

      {/* Live itinerary or join */}
      {activeExpedition ? (
        <section className="mt-3 rounded-2xl border border-nomad-lime/30 bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-nomad-lime">
                <span className="h-1.5 w-1.5 rounded-full bg-nomad-lime" /> Live itinerary
              </p>
              <h2 className="mt-1 truncate text-lg font-bold">{activeExpedition.name}</h2>
              {activeExpedition.location && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" /> {activeExpedition.location}
                </p>
              )}
            </div>
            <span className="shrink-0 rounded-lg border border-border bg-background px-2 py-1 font-mono text-xs">
              {activeExpedition.room_code}
            </span>
          </div>

          {currentDay && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-background px-2 py-1.5">
              <button
                type="button"
                aria-label="Previous day"
                disabled={dayIndex <= 0}
                onClick={() => setViewDay(itineraryDays[dayIndex - 1]?.day_number ?? null)}
                className="rounded-lg p-1.5 text-muted-foreground disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-semibold">
                  Day {currentDay.day_number}
                  {currentDay.title && currentDay.title !== `Day ${currentDay.day_number}`
                    ? ` · ${currentDay.title}`
                    : ""}
                  {currentDay.day_number === todayNumber && (
                    <span className="ml-1.5 rounded-full bg-nomad-lime/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-nomad-lime">
                      Today
                    </span>
                  )}
                </p>
                {currentDay.location && (
                  <p className="truncate text-xs text-muted-foreground">{currentDay.location}</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Next day"
                disabled={dayIndex >= itineraryDays.length - 1}
                onClick={() => setViewDay(itineraryDays[dayIndex + 1]?.day_number ?? null)}
                className="rounded-lg p-1.5 text-muted-foreground disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <ul className="mt-3 space-y-1">
            {steps.length === 0 && (
              <li className="py-2 text-sm text-muted-foreground">Nothing planned for this day.</li>
            )}
            {steps.map((step) => {
              const done = step.status === "completed";
              const skipped = step.status === "skipped";
              const live = step.status === "in_progress";
              return (
                <li
                  key={step.id}
                  className={`rounded-xl px-2 py-2 ${live ? "bg-nomad-lime/10" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-nomad-lime" />
                    ) : skipped ? (
                      <Ban className="h-5 w-5 shrink-0 text-nomad-ember" />
                    ) : live ? (
                      <PlayCircle className="h-5 w-5 shrink-0 text-nomad-lime" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
                    )}
                    <span
                      className={`flex-1 text-sm ${done || skipped ? "text-muted-foreground line-through" : ""}`}
                    >
                      {step.title}
                    </span>
                    {step.time_slot && (
                      <span className="font-mono text-xs text-muted-foreground">{step.time_slot}</span>
                    )}
                  </div>
                  {skipped && (
                    <p className="ml-8 mt-1 text-xs text-nomad-ember">
                      Skipped by your guide{step.status_note ? ` · ${step.status_note}` : ""}
                    </p>
                  )}
                  {!skipped && step.description && (
                    <p className="ml-8 mt-1 text-xs text-muted-foreground">{step.description}</p>
                  )}
                  {live && step.xp_reward > 0 && (
                    <button
                      type="button"
                      disabled={completingStepId === step.id}
                      onClick={() => handleMissionStepComplete(step)}
                      className="ml-8 mt-2 rounded-lg bg-nomad-lime px-3 py-1.5 text-xs font-semibold text-nomad-bg transition-transform active:scale-95 disabled:opacity-60"
                    >
                      {completingStepId === step.id ? "Completing…" : `I'm here · +${step.xp_reward} XP`}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => router.push("/missions")}
            className="mt-3 flex w-full items-center justify-end gap-1 text-sm font-medium text-nomad-lime"
          >
            Open missions <ChevronRight className="h-4 w-4" />
          </button>
        </section>
      ) : (
        <>
        {finishedRoom && (
          <button
            type="button"
            onClick={() => router.push(`/expedition/${finishedRoom.roomId}`)}
            className="mt-3 flex w-full items-center gap-4 rounded-2xl border border-nomad-sky/30 bg-nomad-sky/5 p-4 text-left transition-transform active:scale-[0.98]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-nomad-sky/15 text-nomad-sky">
              <Trophy className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Expedition complete</span>
              <span className="block truncate text-sm text-muted-foreground">
                {finishedRoom.title} · see your recap and final ranking
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
        <section className="mt-3 rounded-2xl border border-border bg-card p-4">
          <p className="font-semibold">Join your expedition</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter the room code from your guide to unlock your live itinerary.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              placeholder="NOMAD1"
              className="min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-2.5 font-mono text-sm uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-nomad-lime/40"
              disabled={isJoining}
            />
            <button
              type="button"
              onClick={handleJoinExpedition}
              disabled={isJoining || !roomCodeInput.trim()}
              className="rounded-xl bg-nomad-lime px-5 py-2.5 font-semibold text-nomad-bg transition-transform active:scale-95 disabled:opacity-50"
            >
              {isJoining ? <Spinner className="h-4 w-4" /> : "Join"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => router.push("/tours")}
            className="mt-3 text-sm text-muted-foreground hover:text-nomad-lime"
          >
            Browse tours →
          </button>
        </section>
        </>
      )}

      {activeExpedition?.id && (
        <RoomLeaderboardCard
          roomId={activeExpedition.id}
          onOpen={() => router.push(`/expedition/${activeExpedition.id}`)}
        />
      )}

      {/* Shagai Shop (locked for now) */}
      <section
        aria-disabled="true"
        className="mt-3 flex items-center gap-4 rounded-2xl border border-nomad-sky/25 bg-nomad-sky/5 p-4"
      >
        <ShagaiIcon size="sm" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Shagai Shop</p>
          <p className="text-sm text-muted-foreground">
            {availablePoints.toLocaleString()} Shagai saved · rewards coming soon
          </p>
        </div>
        <Lock className="h-4 w-4 text-nomad-sky" />
      </section>
    </div>
  );
}
