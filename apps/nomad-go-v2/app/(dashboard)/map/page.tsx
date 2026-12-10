"use client";

import { useRouter } from "next/navigation";
import { Lock, Map } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function MapPage() {
  const router = useRouter();

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 pb-24">
      <div className="max-w-md w-full text-center rounded-3xl border border-nomad-line bg-nomad-surface/40 p-8">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-nomad-bg border border-nomad-line">
          <Map className="w-8 h-8 text-nomad-muted/70" />
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-nomad-bg border border-nomad-line px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-nomad-muted mb-4">
          <Lock className="w-3 h-3" />
          Coming Soon
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Explore Map</h1>
        <p className="text-sm text-nomad-muted mb-6">
          Interactive aimag map and camp discovery are on the way. Check back in a
          future update.
        </p>
        <Button
          onClick={() => router.push("/")}
          className="bg-nomad-lime hover:bg-nomad-lime/90 text-nomad-bg font-semibold"
        >
          Back to Dashboard
        </Button>
      </div>
    </div>
  );
}
