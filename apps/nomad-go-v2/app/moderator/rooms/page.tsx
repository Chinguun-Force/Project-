"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getModeratorRoomsAction,
  getModeratorTripsAction,
  getCompanyGuidesAction,
  createRoomAction,
  removeRoomMemberAction,
  type ModeratorRoom,
} from "../actions";
import { Spinner } from "@/components/ui/spinner";
import { ChevronDown, DoorOpen, Plus, UserMinus, Users } from "lucide-react";

export default function ModeratorRoomsPage() {
  const [rooms, setRooms] = useState<ModeratorRoom[]>([]);
  const [openRoom, setOpenRoom] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [trips, setTrips] = useState<any[]>([]);
  const [guides, setGuides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tripId, setTripId] = useState("");
  const [guideId, setGuideId] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [startDate, setStartDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const [r, t, g] = await Promise.all([
      getModeratorRoomsAction(),
      getModeratorTripsAction(),
      getCompanyGuidesAction(),
    ]);
    setRooms(r);
    setTrips(t);
    setGuides(g);
    setNow(Date.now());
  };

  useEffect(() => {
    (async () => {
      try {
        await load();
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleRemove = async (room: ModeratorRoom, profileId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from ${room.room_code}?`)) return;
    setRemoving(profileId);
    try {
      await removeRoomMemberAction(room.id, profileId);
      toast.success(`${name} removed`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove traveler");
    } finally {
      setRemoving(null);
    }
  };

  const genCode = () => {
    setRoomCode(Math.random().toString(36).substring(2, 8).toUpperCase());
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !roomCode.trim()) {
      return toast.error("Trip template and room code are required");
    }
    setSubmitting(true);
    try {
      await createRoomAction({
        tripId,
        guideId: guideId || null,
        roomCode,
        startDate: startDate || null,
      });
      toast.success("Room created — activities cloned from template");
      setTripId("");
      setGuideId("");
      setRoomCode("");
      setStartDate("");
      await load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="w-8 h-8 text-nomad-lime" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-1 flex items-center gap-2">
        <DoorOpen className="w-6 h-6 text-nomad-ember" />
        Rooms
      </h1>
      <p className="text-sm text-nomad-muted mb-6">
        Start a micro-group: pick a template, assign a guide, share the room code with tourists.
        You create rooms; guides run the live timeline.
      </p>

      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-nomad-line bg-nomad-surface/40 p-5 mb-8 space-y-3"
      >
        <h2 className="text-sm font-semibold text-white">New room (departure)</h2>
        <select
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          className="w-full h-10 rounded-lg bg-nomad-bg border border-nomad-line text-white px-3 text-sm"
          required
        >
          <option value="">Tour template…</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <label className="block text-xs text-nomad-muted">
          First day of the trip
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full h-10 rounded-lg bg-nomad-bg border border-nomad-line text-white px-3 text-sm"
          />
        </label>
        <select
          value={guideId}
          onChange={(e) => setGuideId(e.target.value)}
          className="w-full h-10 rounded-lg bg-nomad-bg border border-nomad-line text-white px-3 text-sm"
        >
          <option value="">Assign guide (optional)</option>
          {guides.map((g) => (
            <option key={g.id} value={g.id}>
              {g.full_name ?? g.id.slice(0, 8)}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Input
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder="Room code (coupon)"
            className="bg-nomad-bg border-nomad-line text-white font-mono uppercase"
            required
          />
          <Button type="button" variant="outline" onClick={genCode} className="shrink-0 border-nomad-line">
            Generate
          </Button>
        </div>
        <Button
          type="submit"
          disabled={submitting || trips.length === 0}
          className="w-full bg-nomad-ember text-nomad-bg font-semibold"
        >
          <Plus className="w-4 h-4 mr-1" />
          Create room
        </Button>
        {trips.length === 0 && (
          <p className="text-xs text-amber-500">Create a tour template first.</p>
        )}
      </form>

      <h2 className="text-sm font-semibold text-nomad-muted mb-3 uppercase tracking-wide">
        Active & past rooms
      </h2>
      <ul className="space-y-2">
        {rooms.length === 0 ? (
          <li className="text-sm text-nomad-muted">No rooms yet.</li>
        ) : (
          rooms.map((r) => (
            <RoomCard
              key={r.id}
              room={r}
              open={openRoom === r.id}
              onToggle={() => setOpenRoom(openRoom === r.id ? null : r.id)}
              removing={removing}
              onRemove={handleRemove}
              now={now}
            />
          ))
        )}
      </ul>
    </div>
  );
}

function timeAgo(iso: string | null, now: number) {
  if (!iso) return "—";
  const m = Math.round((now - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

function dayLabel(r: ModeratorRoom, now: number) {
  if (r.status === "archived") return "Finished";
  if (!r.start_date) return "Active";
  const start = new Date(`${r.start_date}T00:00:00`);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = Math.round((today.getTime() - start.getTime()) / 86400000) + 1;
  return day < 1 ? `Starts in ${1 - day} d` : `Day ${day}`;
}

function RoomCard({
  room: r,
  open,
  onToggle,
  removing,
  onRemove,
  now,
}: {
  room: ModeratorRoom;
  now: number;
  open: boolean;
  onToggle: () => void;
  removing: string | null;
  onRemove: (room: ModeratorRoom, profileId: string, name: string) => void;
}) {
  const done = r.activities_total ? (r.activities_done / r.activities_total) * 100 : 0;
  const skipped = r.activities_total ? (r.activities_skipped / r.activities_total) * 100 : 0;
  const label = dayLabel(r, now);
  const running = r.status === "active" && label.startsWith("Day");
  const stale = running && !!r.last_update && now - new Date(r.last_update).getTime() > 24 * 3600 * 1000;

  return (
    <li className="rounded-lg border border-nomad-line bg-nomad-surface/50 px-4 py-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono font-bold text-nomad-lime">{r.room_code}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            r.status === "archived"
              ? "bg-nomad-line text-nomad-muted"
              : stale
                ? "bg-nomad-ember/15 text-nomad-ember"
                : "bg-nomad-lime/15 text-nomad-lime"
          }`}
        >
          {stale ? "No updates 24 h+" : label}
        </span>
      </div>
      <p className="mt-1 text-white">{r.trips?.title ?? "Trip"}</p>
      <p className="mt-1 text-xs text-nomad-muted">
        Guide: {r.guide_name ?? "—"} · {r.members.length} {r.members.length === 1 ? "traveler" : "travelers"}
      </p>

      {r.activities_total > 0 && (
        <>
          <div className="mt-2 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-nomad-line">
            <div className="h-full rounded-full bg-nomad-lime" style={{ width: `${done}%` }} />
            {skipped > 0 && <div className="h-full rounded-full bg-nomad-muted/60" style={{ width: `${skipped}%` }} />}
          </div>
          <div className="mt-1 flex flex-wrap justify-between gap-2 text-[11px] text-nomad-muted">
            <span className="tabular-nums">
              {r.activities_done}/{r.activities_total} stops done
              {r.activities_skipped > 0 ? ` · ${r.activities_skipped} skipped` : ""}
              {r.current ? ` · Now: ${r.current}` : ""}
            </span>
            <span>Updated {timeAgo(r.last_update, now)}</span>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={onToggle}
        className="mt-2 flex items-center gap-1 text-xs font-medium text-nomad-sky"
      >
        <Users className="h-3.5 w-3.5" /> Travelers
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="mt-2 space-y-1 border-t border-nomad-line pt-2">
          {r.members.length === 0 ? (
            <li className="text-xs text-nomad-muted">No one has joined yet. Share the code {r.room_code}.</li>
          ) : (
            r.members.map((m) => (
              <li key={m.profile_id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate text-white">{m.name}</span>
                <span className="text-nomad-muted">joined {timeAgo(m.joined_at, now)}</span>
                {m.removable && (
                  <button
                    type="button"
                    disabled={removing === m.profile_id}
                    onClick={() => onRemove(r, m.profile_id, m.name)}
                    className="flex items-center gap-1 rounded-md border border-nomad-line px-2 py-0.5 text-nomad-muted hover:text-white disabled:opacity-50"
                    title="Joined by mistake? Removable for 24 h after joining."
                  >
                    {removing === m.profile_id ? <Spinner className="h-3 w-3" /> : <UserMinus className="h-3 w-3" />}
                    Remove
                  </button>
                )}
              </li>
            ))
          )}
          {r.members.some((m) => m.removable) && (
            <li className="pt-1 text-[11px] text-nomad-muted">
              Joined the wrong group? Remove within 24 h. They aren&apos;t billed only if the trip hasn&apos;t
              started and they haven&apos;t completed anything yet.
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
