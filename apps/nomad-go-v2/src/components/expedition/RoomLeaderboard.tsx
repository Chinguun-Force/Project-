"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronRight, Crown, Trophy } from "lucide-react";
import { getRoomRecapAction } from "@/app/actions/gameActions";
import { getOfflineCache, setOfflineCache } from "@/lib/offline/idb";
import { withTimeout } from "@/lib/offline/withTimeout";
import { Skeleton } from "@/components/ui/skeleton";
import {
  shortName,
  visibleRows,
  type RoomLeaderboardEntry,
  type RoomRecap,
} from "@/lib/expedition/recap";

const MEDAL = ["text-[#F4C64D]", "text-[#C9D2E0]", "text-[#D08A52]"];

function Initial({ name, isMe }: { name: string; isMe: boolean }) {
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
        isMe ? "bg-nomad-lime text-nomad-bg" : "bg-nomad-line text-foreground"
      }`}
    >
      {shortName(name).charAt(0).toUpperCase()}
    </span>
  );
}

export function LeaderboardRow({ entry, index }: { entry: RoomLeaderboardEntry; index: number }) {
  const top = entry.rank <= 3 && entry.xp > 0;
  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className={`flex items-center gap-3 rounded-xl px-2 py-2 ${
        entry.is_me ? "bg-nomad-lime/10 ring-1 ring-nomad-lime/30" : ""
      }`}
    >
      <span className="w-6 text-center font-mono text-sm tabular-nums text-muted-foreground">
        {top ? <Crown className={`mx-auto h-4 w-4 ${MEDAL[entry.rank - 1]}`} /> : entry.rank}
      </span>
      <Initial name={entry.name} isMe={entry.is_me} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {shortName(entry.name)}
          {entry.is_me && <span className="ml-1.5 text-xs font-normal text-nomad-lime">you</span>}
        </span>
        <span className="block text-xs text-muted-foreground">
          {entry.missions} {entry.missions === 1 ? "mission" : "missions"} · {entry.quests}{" "}
          {entry.quests === 1 ? "quest" : "quests"}
        </span>
      </span>
      <span className="font-mono text-sm font-bold tabular-nums text-nomad-lime">
        {entry.xp.toLocaleString()} XP
      </span>
    </motion.li>
  );
}

/** Live leaderboard for the traveler's current room (dashboard card). */
export function RoomLeaderboardCard({ roomId, onOpen }: { roomId: string; onOpen?: () => void }) {
  const [recap, setRecap] = useState<RoomRecap | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const key = `room:recap:${roomId}`;
    (async () => {
      try {
        const data = await withTimeout(getRoomRecapAction(roomId), 12000);
        if (cancelled) return;
        setRecap(data);
        if (data) void setOfflineCache(key, data).catch(() => undefined);
      } catch {
        const cached = await getOfflineCache<RoomRecap>(key).catch(() => null);
        if (!cancelled && cached) setRecap(cached);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  if (loading) {
    return (
      <section className="mt-3 rounded-2xl border border-border bg-card p-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-4 h-10 w-full" />
        <Skeleton className="mt-2 h-10 w-full" />
      </section>
    );
  }

  if (!recap || recap.leaderboard.length === 0) return null;

  const entries = recap.leaderboard;
  const { top, me } = visibleRows(entries, 5);
  const myRank = entries.find((e) => e.is_me)?.rank;
  const nobodyScored = entries.every((e) => e.xp === 0);

  return (
    <section className="mt-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-nomad-sky">
            <Trophy className="h-3.5 w-3.5" /> Group leaderboard
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {nobodyScored
              ? "Complete missions on the trip to climb the board."
              : myRank
                ? `You're #${myRank} of ${entries.length}`
                : `${entries.length} travelers`}
          </p>
        </div>
      </div>

      <ul className="mt-3 space-y-1">
        {top.map((e, i) => (
          <LeaderboardRow key={e.profile_id} entry={e} index={i} />
        ))}
        {me && (
          <>
            <li aria-hidden className="py-0.5 text-center text-xs text-muted-foreground">
              ···
            </li>
            <LeaderboardRow entry={me} index={top.length} />
          </>
        )}
      </ul>

      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          className="mt-3 flex w-full items-center justify-end gap-1 text-sm font-medium text-nomad-sky"
        >
          Trip so far <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </section>
  );
}
