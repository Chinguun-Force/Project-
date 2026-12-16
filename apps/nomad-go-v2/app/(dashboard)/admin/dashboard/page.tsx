"use client";

import { useCallback, useEffect, useState } from "react";
import { getAdminDashboardAction } from "./actions";
import { AdminDashboardView } from "@/components/admin/AdminDashboardView";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminDashboard } from "@/lib/admin/dashboardTypes";

const REFRESH_MS = 60_000;

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const apply = useCallback((res: Awaited<ReturnType<typeof getAdminDashboardAction>>) => {
    if (res.ok) {
      setData(res.data);
      setError(null);
    } else {
      setError(res.error);
    }
    setNow(Date.now());
  }, []);

  const fetchDashboard = () =>
    getAdminDashboardAction().catch(() => ({ ok: false as const, error: "Could not load the dashboard." }));

  const refresh = async () => {
    setRefreshing(true);
    apply(await fetchDashboard());
    setRefreshing(false);
  };

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      void fetchDashboard().then((res) => {
        if (!cancelled) apply(res);
      });
    };
    run();
    // Auto-refresh every minute while the tab is visible, and on return to the tab.
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [apply]);

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 pb-12 pt-4">
        {error ? (
          <div className="mt-10 text-center">
            <p className="font-semibold text-foreground">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-4 rounded-xl bg-nomad-lime px-5 py-2.5 font-semibold text-nomad-bg"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            <Skeleton className="h-8 w-40" />
            <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-28 rounded-2xl" />
              ))}
            </div>
            <Skeleton className="mt-4 h-44 w-full rounded-2xl" />
            <Skeleton className="mt-4 h-56 w-full rounded-2xl" />
          </>
        )}
      </div>
    );
  }

  return <AdminDashboardView data={data} refreshing={refreshing} onRefresh={() => void refresh()} now={now} />;
}
