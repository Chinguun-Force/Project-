"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { CloudDownload, CheckCircle2, MapPinOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getCompletedMissionIdsAction, getMissionsAction } from "@/app/actions/gameActions";
import { useAuth } from "@/hooks/useAuth";
import { Spinner } from "@/components/ui/spinner";
import MissionDetailDrawer, { type MissionDetail } from "@/components/missions/MissionDetailDrawer";
import type { MapMission } from "@/components/map/MapView";
import { getRegion } from "@/lib/map/regions";
import {
  deleteRegionPack,
  downloadRegionPack,
  formatBytes,
  isRegionPackAvailable,
  isRegionPackCached,
  type PackProgress,
} from "@/lib/map/offlinePack";
import {
  readCachedCompletedIds,
  readCachedMissions,
  readPendingCompletions,
  withTimeout,
  writeCachedMissions,
} from "@/lib/offline/missionOffline";

// MapLibre touches window/WebGL — client only.
const MapView = dynamic(() => import("@/components/map/MapView"), { ssr: false });

type Mission = MapMission & MissionDetail;

export default function MapPage() {
  const region = getRegion();
  const { user } = useAuth();
  const userId = user?.id;

  const [missions, setMissions] = useState<Mission[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);

  const [available, setAvailable] = useState<boolean | null>(null);
  const [cached, setCached] = useState(false);
  const [progress, setProgress] = useState<PackProgress | null>(null);

  // Missions: cached list first, then the network (same as the Missions tab).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = await readCachedMissions<Mission>();
      if (!cancelled && local?.items.length) setMissions(local.items);
      try {
        const data = (await withTimeout(getMissionsAction(), 12000)) as Mission[];
        if (!cancelled && data.length) {
          setMissions(data);
          void writeCachedMissions(data);
        }
      } catch {
        /* offline: cached pins are already shown */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const [ids, pending] = await Promise.all([readCachedCompletedIds(userId), readPendingCompletions(userId)]);
      if (!cancelled) setCompletedIds(new Set([...ids, ...pending.map((p) => p.missionId)]));
      try {
        const server = await withTimeout(getCompletedMissionIdsAction(userId), 12000);
        if (!cancelled) setCompletedIds((prev) => new Set([...prev, ...server]));
      } catch {
        /* offline */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [isCached, isAvailable] = await Promise.all([isRegionPackCached(region), isRegionPackAvailable(region)]);
      if (cancelled) return;
      setCached(isCached);
      setAvailable(isAvailable);
    })();
    return () => {
      cancelled = true;
    };
  }, [region]);

  const handleDownload = useCallback(async () => {
    setProgress({ loaded: 0, total: region.sizeBytes ?? null });
    try {
      await downloadRegionPack(region, setProgress);
      setCached(true);
      toast.success(`${region.name.mn}-ын газрын зураг offline-д хадгалагдлаа`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Татаж чадсангүй");
    } finally {
      setProgress(null);
    }
  }, [region]);

  const handleDelete = useCallback(async () => {
    await deleteRegionPack(region);
    setCached(false);
    toast.success("Offline газрын зургийг устгалаа");
  }, [region]);

  const detail = useMemo(() => missions.find((m) => m.id === detailId) ?? null, [missions, detailId]);

  return (
    <div className="relative h-[calc(100dvh-9.5rem)] min-h-[420px] md:h-[calc(100dvh-4.5rem)]">
      {available === false ? (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
          <div className="max-w-sm rounded-3xl border border-nomad-line bg-nomad-surface/40 p-8">
            <MapPinOff className="mx-auto mb-4 h-10 w-10 text-nomad-muted" />
            <h1 className="mb-2 text-lg font-bold text-nomad-text">Газрын зураг ачаалагдсангүй</h1>
            <p className="text-sm text-nomad-muted">
              {navigator.onLine
                ? `${region.name.mn}-ын газрын зургийн файл серверт алга байна.`
                : "Сүлжээ алга, offline хувилбар татаагүй байна."}
            </p>
          </div>
        </div>
      ) : (
        <MapView
          region={region}
          missions={missions}
          completedIds={completedIds}
          onMissionClick={setDetailId}
        />
      )}

      {available && (
        <div className="absolute left-3 top-3 z-10">
          {progress ? (
            <div className="flex items-center gap-2 rounded-full border border-nomad-line bg-nomad-bg/90 px-3 py-1.5 text-xs text-nomad-text backdrop-blur">
              <Spinner className="h-3.5 w-3.5" />
              {progress.total
                ? `${Math.round((progress.loaded / progress.total) * 100)}%`
                : formatBytes(progress.loaded)}
            </div>
          ) : cached ? (
            <button
              type="button"
              onClick={handleDelete}
              className="group flex items-center gap-1.5 rounded-full border border-nomad-line bg-nomad-bg/90 px-3 py-1.5 text-xs font-medium text-nomad-lime backdrop-blur active:scale-95"
              title="Offline хувилбарыг устгах"
            >
              <CheckCircle2 className="h-3.5 w-3.5 group-hover:hidden" />
              <Trash2 className="hidden h-3.5 w-3.5 group-hover:block" />
              Offline бэлэн
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded-full bg-nomad-lime px-3 py-1.5 text-xs font-semibold text-nomad-bg shadow active:scale-95"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              Offline татах{region.sizeBytes ? ` · ${formatBytes(region.sizeBytes)}` : ""}
            </button>
          )}
        </div>
      )}

      <MissionDetailDrawer mission={detail} onOpenChange={(open) => !open && setDetailId(null)} />
    </div>
  );
}
