"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import { getToursAction } from "@/app/actions/gameActions";
import { Skeleton } from "@/components/ui/skeleton";

type TourCard = Awaited<ReturnType<typeof getToursAction>>[number];

const FALLBACK_IMAGES = ["/quest-steppe.jpg", "/quest-terelj.jpg"];

export default function ToursPage() {
  const [tours, setTours] = useState<TourCard[] | null>(null);

  useEffect(() => {
    getToursAction().then(setTours).catch(() => setTours([]));
  }, []);

  return (
    <div className="mx-auto w-full max-w-md space-y-4 px-4 pb-8 pt-4 md:max-w-2xl">
      <h1 className="text-2xl font-bold">Tours</h1>

      {tours === null ? (
        <Skeleton className="h-64 w-full rounded-2xl bg-nomad-surface" />
      ) : tours.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No tours published yet.
        </p>
      ) : (
        tours.map((tour, i) => (
          <Link
            key={tour.id}
            href={`/tours/${tour.id}`}
            className="block overflow-hidden rounded-2xl border border-border bg-card transition-transform active:scale-95"
          >
            <img
              src={tour.image_url || FALLBACK_IMAGES[i % 2]}
              alt={tour.name}
              loading="lazy"
              className="h-44 w-full object-cover"
            />
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-bold">{tour.name}</h2>
                {tour.price != null && (
                  <span className="whitespace-nowrap font-bold text-nomad-lime">
                    ${Number(tour.price).toLocaleString()}
                  </span>
                )}
              </div>
              {tour.description && (
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{tour.description}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                {tour.duration_days != null && (
                  <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
                    <Clock className="h-3 w-3" />
                    {tour.duration_days} days
                  </span>
                )}
                {tour.topMissions.map((m) => (
                  <span
                    key={m.id}
                    className="rounded-full bg-nomad-lime/15 px-2 py-0.5 font-semibold text-nomad-lime"
                  >
                    {m.title} · {m.xp_reward ?? 0} XP
                  </span>
                ))}
                {tour.extraMissionCount > 0 && (
                  <span className="rounded-full bg-secondary px-2 py-0.5">+{tour.extraMissionCount}</span>
                )}
              </div>
              {tour.companyName && (
                <p className="mt-2 text-xs text-muted-foreground">by {tour.companyName}</p>
              )}
            </div>
          </Link>
        ))
      )}
    </div>
  );
}
