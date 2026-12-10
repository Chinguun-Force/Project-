"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Ban, CalendarClock, CheckCircle2, Circle, PlayCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  addRoomActivityAction,
  editRoomActivityAction,
  skipRoomActivityAction,
  updateRoomActivityStatusAction,
  type ActivityStatus,
} from "../../../app/guide/actions";
import { currentDayNumber, dayLabel, mergeDays, type ItineraryDay } from "@/lib/tours/itineraryDay";

export type GuideActivity = {
  id: string;
  name: string;
  status: ActivityStatus;
  day_number: number;
  start_time: string | null;
  description: string | null;
  status_note: string | null;
};

type Props = {
  roomId: string;
  days: ItineraryDay[];
  activities: GuideActivity[];
  startDate: string | null;
  onChanged: () => Promise<void>;
};

const STATUS = {
  pending: { label: "Not started", icon: Circle, className: "text-nomad-muted" },
  in_progress: { label: "In progress", icon: PlayCircle, className: "text-nomad-lime" },
  completed: { label: "Done", icon: CheckCircle2, className: "text-nomad-lime" },
  skipped: { label: "Skipped", icon: Ban, className: "text-nomad-ember" },
} as const;

const fieldClass =
  "h-10 rounded-lg border border-nomad-line bg-nomad-bg px-3 text-sm text-white placeholder:text-nomad-muted";

export default function GuideDayTimeline({ roomId, days, activities, startDate, onChanged }: Props) {
  const allDays = mergeDays(days, activities);
  const [dayNumber, setDayNumber] = useState(() =>
    currentDayNumber(startDate, allDays.length, activities),
  );
  const day = allDays.find((d) => d.day_number === dayNumber) ?? allDays[0];
  const todayNumber = currentDayNumber(startDate, allDays.length, activities);
  const dayActivities = activities.filter((a) => a.day_number === day.day_number);

  return (
    <section>
      <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
        {allDays.map((d) => {
          const active = d.day_number === day.day_number;
          return (
            <button
              key={d.day_number}
              type="button"
              onClick={() => setDayNumber(d.day_number)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                active
                  ? "border-nomad-lime bg-nomad-lime text-nomad-bg"
                  : "border-nomad-line text-nomad-muted"
              }`}
            >
              Day {d.day_number}
              {d.day_number === todayNumber && startDate ? " · today" : ""}
            </button>
          );
        })}
      </div>

      <h2 className="text-lg font-bold text-white">{dayLabel(day)}</h2>
      {day.location && <p className="text-sm text-nomad-muted">{day.location}</p>}

      <ol className="mt-4 space-y-3">
        {dayActivities.length === 0 && (
          <li className="text-sm text-nomad-muted">Nothing planned for this day.</li>
        )}
        {dayActivities.map((a) => (
          <ActivityCard
            key={a.id}
            roomId={roomId}
            activity={a}
            dayNumbers={allDays.map((d) => d.day_number)}
            onChanged={onChanged}
          />
        ))}
      </ol>

      <AddActivityForm roomId={roomId} dayNumber={day.day_number} onChanged={onChanged} />
    </section>
  );
}

function ActivityCard({
  roomId,
  activity: a,
  dayNumbers,
  onChanged,
}: {
  roomId: string;
  activity: GuideActivity;
  dayNumbers: number[];
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"none" | "move" | "skip">("none");
  const [moveDay, setMoveDay] = useState(a.day_number);
  const [moveTime, setMoveTime] = useState(a.start_time ?? "");
  const [reason, setReason] = useState("");
  const cfg = STATUS[a.status] ?? STATUS.pending;
  const Icon = cfg.icon;
  const finished = a.status === "completed" || a.status === "skipped";

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
      setMode("none");
      await onChanged();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li
      className={`rounded-2xl border bg-card p-4 ${
        a.status === "in_progress" ? "border-nomad-lime/50" : "border-border"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="w-12 shrink-0 pt-0.5 font-mono text-sm text-nomad-muted">
          {a.start_time || "—"}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`font-semibold ${a.status === "skipped" ? "text-nomad-muted line-through" : ""}`}>
            {a.name}
          </p>
          {a.description && <p className="mt-0.5 text-xs text-nomad-muted">{a.description}</p>}
          <p className={`mt-1 flex items-center gap-1 text-xs ${cfg.className}`}>
            <Icon className="h-3.5 w-3.5" />
            {cfg.label}
            {a.status === "skipped" && a.status_note ? ` · ${a.status_note}` : ""}
          </p>
        </div>
      </div>

      {!finished && mode === "none" && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              disabled={busy || a.status === "in_progress"}
              onClick={() => run(() => updateRoomActivityStatusAction(a.id, roomId, "in_progress"))}
              className="h-11 border-border"
            >
              {a.status === "in_progress" ? "Started" : "Start"}
            </Button>
            <Button
              disabled={busy}
              onClick={() => run(() => updateRoomActivityStatusAction(a.id, roomId, "completed"))}
              className="h-11 font-semibold"
            >
              {busy ? <Spinner className="h-4 w-4" /> : "Complete"}
            </Button>
          </div>
          <div className="mt-2 flex gap-4 text-xs">
            <button type="button" onClick={() => setMode("move")} className="flex items-center gap-1 text-nomad-sky">
              <CalendarClock className="h-3.5 w-3.5" /> Move
            </button>
            <button type="button" onClick={() => setMode("skip")} className="flex items-center gap-1 text-nomad-ember">
              <Ban className="h-3.5 w-3.5" /> Skip
            </button>
          </div>
        </>
      )}

      {mode === "move" && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={moveDay}
              onChange={(e) => setMoveDay(Number(e.target.value))}
              className={fieldClass}
              aria-label="Move to day"
            >
              {[...new Set([...dayNumbers, Math.max(...dayNumbers) + 1])].map((n) => (
                <option key={n} value={n}>
                  Day {n}
                </option>
              ))}
            </select>
            <input
              type="time"
              value={moveTime}
              onChange={(e) => setMoveTime(e.target.value)}
              className={fieldClass}
              aria-label="New time"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setMode("none")} className="h-10 border-border">
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                run(
                  () => editRoomActivityAction(a.id, roomId, { dayNumber: moveDay, startTime: moveTime }),
                  "Moved — travelers notified",
                )
              }
              className="h-10"
            >
              Save
            </Button>
          </div>
        </div>
      )}

      {mode === "skip" && (
        <div className="mt-3 space-y-2">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            placeholder="Why? e.g. Storm, road closed"
            className={`${fieldClass} w-full`}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setMode("none")} className="h-10 border-border">
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                run(() => skipRoomActivityAction(a.id, roomId, reason), "Skipped — travelers notified")
              }
              className="h-10 bg-nomad-ember text-nomad-bg hover:bg-nomad-ember/90"
            >
              Skip activity
            </Button>
          </div>
        </div>
      )}

      {finished && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => updateRoomActivityStatusAction(a.id, roomId, "pending"))}
          className="mt-2 text-xs text-nomad-muted underline-offset-2 hover:underline"
        >
          Undo
        </button>
      )}
    </li>
  );
}

function AddActivityForm({
  roomId,
  dayNumber,
  onChanged,
}: {
  roomId: string;
  dayNumber: number;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex w-full items-center justify-center gap-1 rounded-2xl border border-dashed border-nomad-line py-3 text-sm text-nomad-muted"
      >
        <Plus className="h-4 w-4" /> Add activity to Day {dayNumber}
      </button>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await addRoomActivityAction(roomId, { dayNumber, name, startTime: time, description: note });
      toast.success("Added — travelers notified");
      setName("");
      setTime("");
      setNote("");
      setOpen(false);
      await onChanged();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-2 rounded-2xl border border-nomad-line p-4">
      <div className="grid grid-cols-[110px_1fr] gap-2">
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Visit a nomad family"
          className={fieldClass}
        />
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Tip or safety note (optional)"
        className={`${fieldClass} w-full`}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-10 border-border">
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !name.trim()} className="h-10">
          {busy ? <Spinner className="h-4 w-4" /> : "Add"}
        </Button>
      </div>
    </form>
  );
}
