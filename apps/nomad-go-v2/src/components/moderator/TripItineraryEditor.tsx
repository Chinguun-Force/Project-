"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Clock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  addTripActivityAction,
  deleteTripActivityAction,
  getTripItineraryAction,
  updateTripActivityAction,
  updateTripDayAction,
  type TripActivity,
  type TripDay,
} from "../../../app/moderator/actions";

type Props = {
  tripId: string;
  /** Bump to reload after the trip's number of days changes. */
  refreshKey?: number;
};

/** Day-by-day plan for a tour template: each day has a title, place and its activities. */
export default function TripItineraryEditor({ tripId, refreshKey = 0 }: Props) {
  const [days, setDays] = useState<TripDay[]>([]);
  const [activities, setActivities] = useState<TripActivity[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await getTripItineraryAction(tripId);
      setDays(data.days);
      setActivities(data.activities);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load, refreshKey]);

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner className="h-6 w-6 text-nomad-lime" />
      </div>
    );
  }

  if (days.length === 0) {
    return (
      <p className="text-sm text-nomad-muted">
        Set the number of days for this tour above to start planning each day.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {days.map((day) => (
        <DayCard
          key={day.day_number}
          tripId={tripId}
          day={day}
          dayCount={days.length}
          activities={activities.filter((a) => a.day_number === day.day_number)}
          onChanged={load}
        />
      ))}
    </div>
  );
}

function DayCard({
  tripId,
  day,
  dayCount,
  activities,
  onChanged,
}: {
  tripId: string;
  day: TripDay;
  dayCount: number;
  activities: TripActivity[];
  onChanged: () => Promise<void>;
}) {
  const [title, setTitle] = useState(day.title);
  const [location, setLocation] = useState(day.location ?? "");
  const [name, setName] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const saveDay = async () => {
    if (title === day.title && location === (day.location ?? "")) return;
    try {
      await updateTripDayAction(tripId, day.day_number, { title, location });
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await addTripActivityAction({
        tripId,
        dayNumber: day.day_number,
        name,
        startTime: time,
        description: note,
      });
      setName("");
      setTime("");
      setNote("");
      await onChanged();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await onChanged();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-nomad-line bg-nomad-bg/50 p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-nomad-lime">Day {day.day_number}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveDay}
          placeholder="Day title, e.g. Zhangjiajie"
          className="bg-nomad-bg border-nomad-line text-white"
        />
        <Input
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          onBlur={saveDay}
          placeholder="Where you stay / main place"
          className="bg-nomad-bg border-nomad-line text-white"
        />
      </div>

      <ul className="mt-3 space-y-2">
        {activities.map((a) => (
          <li key={a.id} className="flex items-start gap-2 rounded-lg bg-nomad-surface/60 px-3 py-2 text-sm">
            <span className="w-12 shrink-0 font-mono text-xs text-nomad-muted">{a.start_time || "—"}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-white">{a.name}</span>
              {a.description && <span className="block text-xs text-nomad-muted">{a.description}</span>}
            </span>
            <select
              aria-label="Move to day"
              value={a.day_number}
              disabled={busy}
              onChange={(e) =>
                run(() => updateTripActivityAction(a.id, { dayNumber: Number(e.target.value) }))
              }
              className="h-8 rounded-md border border-nomad-line bg-nomad-bg px-1 text-xs text-white"
            >
              {Array.from({ length: dayCount }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  Day {i + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={`Delete ${a.name}`}
              disabled={busy}
              onClick={() => run(() => deleteTripActivityAction(a.id))}
              className="p-1 text-nomad-muted hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
        {activities.length === 0 && <li className="text-xs text-nomad-muted">No activities for this day yet.</li>}
      </ul>

      <form onSubmit={add} className="mt-3 grid gap-2 sm:grid-cols-[110px_1fr]">
        <div className="relative">
          <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-nomad-muted" />
          <Input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="bg-nomad-bg border-nomad-line pl-8 text-white"
          />
        </div>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Activity, e.g. Walk on the glass bridge"
          className="bg-nomad-bg border-nomad-line text-white"
        />
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Tip or safety note (optional)"
          className="bg-nomad-bg border-nomad-line text-white sm:col-span-2"
        />
        <Button type="submit" size="sm" disabled={busy || !name.trim()} className="sm:col-span-2">
          <Plus className="mr-1 h-4 w-4" /> Add to Day {day.day_number}
        </Button>
      </form>
    </div>
  );
}
