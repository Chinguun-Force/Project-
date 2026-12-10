"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, Clock, Globe, Mail } from "lucide-react";
import { getTourDetailsAction } from "@/app/actions/gameActions";
import { Skeleton } from "@/components/ui/skeleton";

type TourDetail = NonNullable<Awaited<ReturnType<typeof getTourDetailsAction>>>;

export default function TourDetailsPage() {
  const params = useParams();
  const id = params?.id as string;
  const [tour, setTour] = useState<TourDetail | null | undefined>(undefined);

  useEffect(() => {
    if (!id) return;
    getTourDetailsAction(id).then(setTour).catch(() => setTour(null));
  }, [id]);

  if (tour === undefined) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pt-4 md:max-w-2xl">
        <Skeleton className="h-96 w-full rounded-2xl bg-nomad-surface" />
      </div>
    );
  }

  if (!tour) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pt-4 md:max-w-2xl">
        <p className="text-muted-foreground">Tour not found.</p>
      </div>
    );
  }

  const missions = tour.missions ?? [];
  const top = missions.slice(0, 2);
  const more = Math.max(0, missions.length - 2);
  const company = tour.company;

  return (
    <div className="mx-auto w-full max-w-md space-y-4 px-4 pb-8 pt-4 md:max-w-2xl">
      <Link href="/tours" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="h-4 w-4" /> Tours
      </Link>

      <img
        src={tour.image_url || "/quest-steppe.jpg"}
        alt={tour.name}
        className="h-56 w-full rounded-2xl object-cover"
      />

      <div>
        <h1 className="text-2xl font-bold">{tour.name}</h1>
        <div className="mt-2 flex items-center gap-3 text-sm">
          {tour.duration_days != null && (
            <span className="flex items-center gap-1 text-muted-foreground">
              <Clock className="h-4 w-4" />
              {tour.duration_days} days
            </span>
          )}
          {tour.price != null && (
            <>
              <span className="text-xl font-bold text-nomad-lime">
                ${Number(tour.price).toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">per person</span>
            </>
          )}
        </div>
        {tour.description && (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{tour.description}</p>
        )}
      </div>

      {missions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          {top.map((m) => (
            <span
              key={m.id}
              className="rounded-full bg-nomad-lime/15 px-2.5 py-1 font-semibold text-nomad-lime"
            >
              🏅 {m.title} · {m.xp_reward ?? 0} XP
            </span>
          ))}
          {more > 0 && (
            <span className="rounded-full bg-secondary px-2.5 py-1">+{more} more sights</span>
          )}
        </div>
      )}

      {tour.journey_days.some((d) => d.journey_steps.length > 0) && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-bold">Itinerary</h2>
          <ol className="mt-3 space-y-4">
            {tour.journey_days.map((day) => (
              <li key={day.id}>
                <p className="text-xs font-bold uppercase tracking-wider text-nomad-lime">
                  Day {day.day_number}
                  {day.title && day.title !== `Day ${day.day_number}` ? ` · ${day.title}` : ""}
                </p>
                {day.location && <p className="text-xs text-muted-foreground">{day.location}</p>}
                {day.journey_steps.length > 0 ? (
                  <ul className="mt-1.5 space-y-1">
                    {day.journey_steps.map((step) => (
                      <li key={step.id} className="flex gap-2 text-sm">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                        <span>
                          {step.time_slot && (
                            <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                              {step.time_slot}
                            </span>
                          )}
                          {step.title}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">Free day</p>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-muted-foreground">
            Your guide may adjust the plan for weather or road conditions.
          </p>
        </section>
      )}

      {company && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            {company.logoUrl ? (
              <img src={company.logoUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-nomad-sky text-lg font-bold text-nomad-bg">
                {company.name.slice(0, 1)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 font-semibold">
                <span className="truncate">{company.name}</span>
                <BadgeCheck className="h-4 w-4 shrink-0 text-nomad-lime" />
              </p>
              <p className="text-xs text-muted-foreground">
                Local operator{company.location ? ` · ${company.location}` : ""}
              </p>
            </div>
          </div>
          {company.description && (
            <p className="mt-3 text-xs text-muted-foreground">{company.description}</p>
          )}
          {(company.contactEmail || company.website) && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {company.contactEmail && (
                <a href={`mailto:${company.contactEmail}`} className="flex items-center gap-1">
                  <Mail className="h-3 w-3" />
                  {company.contactEmail}
                </a>
              )}
              {company.website && (
                <a href={company.website} target="_blank" rel="noreferrer" className="flex items-center gap-1">
                  <Globe className="h-3 w-3" />
                  {company.website.replace(/^https?:\/\//, "")}
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <Link
        href="/"
        className="flex h-14 w-full items-center justify-center rounded-2xl bg-nomad-lime text-lg font-bold text-nomad-bg transition-transform active:scale-95"
      >
        Join with room code
      </Link>
      <p className="text-center text-xs text-muted-foreground">
        Booked with this operator? Enter the room code from your guide on the Dashboard.
      </p>
    </div>
  );
}
