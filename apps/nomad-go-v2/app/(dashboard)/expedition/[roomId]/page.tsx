"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { getRoomRecapAction } from "@/app/actions/gameActions";
import { getOfflineCache, setOfflineCache } from "@/lib/offline/idb";
import { withTimeout } from "@/lib/offline/withTimeout";
import { Skeleton } from "@/components/ui/skeleton";
import { ExpeditionRecapView } from "@/components/expedition/ExpeditionRecapView";
import { recapSeenKey, type RoomRecap } from "@/lib/expedition/recap";

export default function ExpeditionRecapPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [recap, setRecap] = useState<RoomRecap | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!roomId) return;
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
        if (!cancelled) setRecap(cached);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  // Opening the recap once is enough; the dashboard stops auto-opening it.
  useEffect(() => {
    if (!user?.id || !recap || recap.room.status !== "archived") return;
    try {
      localStorage.setItem(recapSeenKey(user.id, recap.room.id), "1");
    } catch {
      /* storage optional */
    }
  }, [user?.id, recap]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pb-8 pt-4 md:max-w-2xl">
        <Skeleton className="h-48 w-full rounded-3xl" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="mt-3 h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!recap) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pb-8 pt-10 text-center">
        <p className="font-semibold">Recap not available</p>
        <p className="mt-1 text-sm text-muted-foreground">
          You may not be part of this expedition, or you&apos;re offline.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 rounded-xl bg-nomad-lime px-5 py-2.5 font-semibold text-nomad-bg"
        >
          Back home
        </button>
      </div>
    );
  }

  return <ExpeditionRecapView recap={recap} onHome={() => router.push("/")} />;
}
