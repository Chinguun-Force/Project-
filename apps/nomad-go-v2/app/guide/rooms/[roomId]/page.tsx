"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  getGuideRoomDetailAction,
  sendRoomReminderAction,
} from "../../actions";
import { Button } from "@/components/ui/button";
import GuideDayTimeline, { type GuideActivity } from "@/components/guide/GuideDayTimeline";
import type { ItineraryDay } from "@/lib/tours/itineraryDay";
import { Spinner } from "@/components/ui/spinner";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Globe,
  PlayCircle,
  Send,
} from "lucide-react";

export default function GuideRoomTimelinePage() {
  const params = useParams();
  const router = useRouter();
  const roomId = params.roomId as string;

  const [loading, setLoading] = useState(true);
  const [room, setRoom] = useState<{
    id: string;
    room_code: string;
    status: string;
    trip_title: string;
    start_date?: string | null;
  } | null>(null);
  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [activities, setActivities] = useState<GuideActivity[]>([]);
  const [missions, setMissions] = useState<any[]>([]);
  const [reminder, setReminder] = useState("");
  const [sendingReminder, setSendingReminder] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getGuideRoomDetailAction(roomId);
      setRoom(data.room);
      setActivities(data.activities as GuideActivity[]);
      setDays(data.days);
      setMissions(data.missions ?? []);
    } catch (e: any) {
      toast.error(e.message);
      router.push("/guide");
    } finally {
      setLoading(false);
    }
  }, [roomId, router]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSendReminder = async () => {
    const message = reminder.trim();
    if (!message || sendingReminder) return;
    setSendingReminder(true);
    try {
      const { delivered } = await sendRoomReminderAction(roomId, message);
      setReminder("");
      toast.success(
        delivered > 0
          ? `Reminder pushed to ${delivered} device${delivered === 1 ? "" : "s"}.`
          : "Reminder sent. No travelers have notifications on yet."
      );
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSendingReminder(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="w-8 h-8 text-nomad-sky" />
      </div>
    );
  }

  if (!room) return null;

  return (
    <div className="max-w-2xl mx-auto">
      <Link
        href="/guide"
        className="inline-flex items-center gap-1 text-sm text-nomad-muted hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to rooms
      </Link>

      <div className="mb-8">
        <p className="font-mono text-nomad-sky font-bold text-lg">{room.room_code}</p>
        <h1 className="text-2xl font-bold text-white mt-1">{room.trip_title}</h1>
        <p className="text-sm text-nomad-muted mt-1 capitalize">Room {room.status}</p>
      </div>

      {/* Push reminder / tip to the whole room */}
      <section className="mb-8 rounded-xl border border-nomad-line bg-nomad-surface/40 p-4">
        <h2 className="text-sm font-semibold text-nomad-muted uppercase tracking-wide mb-3 flex items-center gap-2">
          <Send className="w-4 h-4 text-nomad-sky" />
          Send a tip to your travelers
        </h2>
        <textarea
          value={reminder}
          onChange={(e) => setReminder(e.target.value)}
          maxLength={280}
          rows={2}
          placeholder="e.g. Bring water and a hat before the horse ride 🐎"
          className="w-full rounded-lg bg-nomad-bg border border-nomad-line px-3 py-2 text-sm text-white placeholder:text-nomad-muted focus:outline-none focus:border-nomad-sky/50 resize-none"
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-[11px] text-nomad-muted">
            {reminder.length}/280 · Pushed to travelers with notifications on
          </span>
          <Button
            size="sm"
            disabled={sendingReminder || !reminder.trim()}
            onClick={handleSendReminder}
            className="bg-nomad-sky text-nomad-bg text-xs h-8 font-semibold"
          >
            {sendingReminder ? (
              <Spinner className="w-3 h-3" />
            ) : (
              <>
                <Send className="w-3.5 h-3.5 mr-1" />
                Send reminder
              </>
            )}
          </Button>
        </div>
      </section>

      {missions.length > 0 && (
        <section className="mb-8 rounded-xl border border-nomad-line bg-nomad-surface/40 p-4">
          <h2 className="text-sm font-semibold text-nomad-muted uppercase tracking-wide mb-3 flex items-center gap-2">
            <Globe className="w-4 h-4 text-nomad-sky" />
            Places for travelers (missions)
          </h2>
          <ul className="space-y-2">
            {missions.map((m) => (
              <li
                key={m.id}
                className="text-sm text-white bg-nomad-bg/60 rounded-lg px-3 py-2 flex justify-between gap-2"
              >
                <span>{m.title}</span>
                <span className="text-xs text-nomad-muted shrink-0">
                  {(m.xp_reward ?? 0) > 0 ? `+${m.xp_reward} XP` : null}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-nomad-muted mt-2">
            Tourists earn XP when they enter each sight radius.
          </p>
        </section>
      )}

      <GuideDayTimeline
        roomId={roomId}
        days={days}
        activities={activities}
        startDate={room.start_date ?? null}
        onChanged={load}
      />
    </div>
  );
}
