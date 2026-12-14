"use client";

import { useEffect, useState } from "react";
import { useSerwist } from "@serwist/turbopack/react";
import { useAuth } from "@/hooks/useAuth";
import { IosInstallGuide } from "@/components/IosInstallGuide";
import {
  dismissIosInstallGuideForDays,
  shouldAutoShowIosInstallGuide,
} from "@/lib/pwa/iosInstall";

type DeferredInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

/** Pages saved for offline use right after install (see app/sw.ts "pages-nav"). */
const OFFLINE_ROUTES = ["/", "/missions", "/quests", "/tours", "/profile", "/settings"];
const WARM_KEY_PREFIX = "nomad:offline-warmed-at";
const WARM_EVERY_MS = 6 * 60 * 60 * 1000;

export function PwaClient() {
  const [isOffline, setIsOffline] = useState(false);
  const [installEvent, setInstallEvent] = useState<DeferredInstallPromptEvent | null>(null);
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    setIsOffline(!navigator.onLine);

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as DeferredInstallPromptEvent);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  useEffect(() => {
    if (shouldAutoShowIosInstallGuide()) {
      setShowIosGuide(true);
    }
  }, []);

  const { serwist } = useSerwist();
  const { user } = useAuth();

  useEffect(() => {
    if (!serwist) return;
    // skipWaiting is on, so an update takes over at once; offer a reload so
    // the page and its newly cached files match. First install needs none.
    const handleControlling = (event: { isUpdate?: boolean }) => {
      if (event.isUpdate) setIsUpdateAvailable(true);
    };
    serwist.addEventListener("controlling", handleControlling);
    return () => serwist.removeEventListener("controlling", handleControlling);
  }, [serwist]);

  // Save the main tabs for offline use once signed in (pages are per user).
  useEffect(() => {
    if (!serwist || !user?.id || !navigator.onLine) return;
    let cancelled = false;
    const warm = async () => {
      try {
        const warmKey = `${WARM_KEY_PREFIX}:${user.id}`;
        const last = Number(window.localStorage.getItem(warmKey) ?? 0);
        if (Date.now() - last < WARM_EVERY_MS) return;
        await navigator.serviceWorker.ready;
        if (cancelled) return;
        await serwist.messageSW({ type: "CACHE_URLS", payload: { urlsToCache: OFFLINE_ROUTES } });
        window.localStorage.setItem(warmKey, String(Date.now()));
      } catch {
        /* next visit */
      }
    };
    // Let the current page finish loading first.
    const timer = window.setTimeout(warm, 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [serwist, user?.id]);

  return (
    <>
      {isOffline ? (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs text-amber-300 backdrop-blur-md">
          Offline — saved pages still work; progress syncs when you reconnect.
        </div>
      ) : null}

      {installEvent ? (
        <button
          type="button"
          onClick={async () => {
            await installEvent.prompt();
            await installEvent.userChoice;
            setInstallEvent(null);
          }}
          className="fixed bottom-4 right-4 z-50 rounded-xl bg-primary px-4 py-2 text-xs text-background shadow-lg"
        >
          Install App
        </button>
      ) : null}

      {isUpdateAvailable ? (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-primary/40 bg-background/95 px-3 py-2 text-xs text-foreground shadow-lg backdrop-blur">
          <span>Update available</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-primary px-2 py-1 text-background"
          >
            Refresh
          </button>
        </div>
      ) : null}

      <IosInstallGuide
        open={showIosGuide}
        onOpenChange={setShowIosGuide}
        persistDismiss
        onDismiss={dismissIosInstallGuideForDays}
      />
    </>
  );
}
