"use client";

import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Compass,
  Crown,
  MapPin,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { LeaderboardRow } from "@/components/expedition/RoomLeaderboard";
import { shortName, type RoomRecap } from "@/lib/expedition/recap";

const PODIUM = [
  { place: 2, height: "h-16", tint: "text-[#C9D2E0]" },
  { place: 1, height: "h-24", tint: "text-[#F4C64D]" },
  { place: 3, height: "h-12", tint: "text-[#D08A52]" },
];

function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}


export function ExpeditionRecapView({ recap, onHome }: { recap: RoomRecap; onHome: () => void }) {
  const { room, activities, leaderboard, my_missions } = recap;
  const finished = room.status === "archived";
  const me = leaderboard.find((e) => e.is_me);
  const myXp = me?.xp ?? 0;
  const podium = leaderboard.filter((e) => e.xp > 0).slice(0, 3);
  const dates = [formatDate(room.start_date), finished ? formatDate(room.ended_at) : null]
    .filter(Boolean)
    .join(" – ");

  const stats = [
    { icon: CalendarDays, label: "Days", value: activities.days || room.duration_days || 0, tint: "text-nomad-sky" },
    { icon: CheckCircle2, label: "Stops visited", value: `${activities.completed}/${activities.total}`, tint: "text-nomad-lime" },
    { icon: Compass, label: "Missions", value: me?.missions ?? my_missions.length, tint: "text-nomad-lime" },
    { icon: Sparkles, label: "XP earned", value: myXp.toLocaleString(), tint: "text-nomad-lime" },
  ];

  const handleShare = async () => {
    const lines = [
      `${room.title} ${finished ? "— expedition complete!" : "— so far"}`,
      `${activities.completed} stops · ${me?.missions ?? 0} missions · ${myXp.toLocaleString()} XP`,
      me ? `#${me.rank} of ${leaderboard.length} in our group` : null,
      "Explored with Nomad-Go",
    ].filter(Boolean);
    const text = lines.join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ title: room.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast.success("Recap copied — paste it anywhere.");
    } catch {
      /* user cancelled share */
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-10 pt-4 md:max-w-2xl">
      <button
        type="button"
        onClick={onHome}
        className="mb-3 flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Home
      </button>

      {/* Hero */}
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        className="relative overflow-hidden rounded-3xl border border-nomad-lime/30 bg-card"
      >
        {room.image_url && (
          <img src={room.image_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-nomad-bg via-nomad-bg/70 to-transparent" />
        <div className="relative px-5 pb-5 pt-16">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-nomad-lime">
            <Trophy className="h-3.5 w-3.5" /> {finished ? "Expedition complete" : "Trip so far"}
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-tight">{room.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {room.location && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {room.location}
              </span>
            )}
            {dates && <span>{dates}</span>}
          </p>
          {me && (
            <div className="mt-4 flex items-end gap-2">
              <span className="text-5xl font-black tabular-nums text-nomad-sky">#{me.rank}</span>
              <span className="pb-1.5 text-sm text-muted-foreground">of {leaderboard.length} travelers</span>
            </div>
          )}
        </div>
      </motion.section>

      {/* Stats */}
      <section className="mt-3 grid grid-cols-2 gap-2">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.05 }}
            className="rounded-2xl border border-border bg-card p-3"
          >
            <s.icon className={`h-4 w-4 ${s.tint}`} />
            <p className="mt-2 text-xl font-bold tabular-nums">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </motion.div>
        ))}
      </section>
      {activities.skipped > 0 && (
        <p className="mt-2 px-1 text-xs text-muted-foreground">
          {activities.skipped} planned {activities.skipped === 1 ? "stop was" : "stops were"} skipped by your guide.
        </p>
      )}

      {/* Podium */}
      {podium.length > 0 && (
        <section className="mt-3 rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-nomad-sky">Top explorers</p>
          <div className="mt-4 flex items-end justify-center gap-3">
            {PODIUM.map((slot, i) => {
              const entry = podium[slot.place - 1];
              if (!entry) return <div key={slot.place} className="w-20" />;
              return (
                <motion.div
                  key={slot.place}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.12, type: "spring", stiffness: 220, damping: 18 }}
                  className="flex w-20 flex-col items-center"
                >
                  <Crown className={`h-5 w-5 ${slot.tint}`} />
                  <span
                    className={`mt-1 flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ${
                      entry.is_me ? "bg-nomad-lime text-nomad-bg" : "bg-nomad-line"
                    }`}
                  >
                    {shortName(entry.name).charAt(0).toUpperCase()}
                  </span>
                  <span className="mt-1 w-full truncate text-center text-xs font-semibold">
                    {shortName(entry.name)}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-nomad-lime">
                    {entry.xp.toLocaleString()}
                  </span>
                  <div
                    className={`mt-1 w-full rounded-t-lg bg-nomad-line/70 ${slot.height} flex items-start justify-center pt-1 font-bold text-muted-foreground`}
                  >
                    {slot.place}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full leaderboard */}
      <section className="mt-3 rounded-2xl border border-border bg-card p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-nomad-sky">Group leaderboard</p>
        <ul className="mt-3 space-y-1">
          {leaderboard.map((e, i) => (
            <LeaderboardRow key={e.profile_id} entry={e} index={i} />
          ))}
        </ul>
      </section>

      {/* My missions */}
      <section className="mt-3 rounded-2xl border border-border bg-card p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-nomad-lime">Your missions</p>
        {my_missions.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No missions completed on this trip.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {my_missions.map((m) => (
              <li key={m.id} className="flex items-center gap-3">
                {m.image_url ? (
                          <img src={m.image_url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-nomad-line">
                    <Compass className="h-4 w-4 text-muted-foreground" />
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.title}</span>
                <span className="font-mono text-xs tabular-nums text-nomad-lime">+{m.xp} XP</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        type="button"
        onClick={handleShare}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-nomad-lime py-3 font-semibold text-nomad-bg transition-transform active:scale-[0.98]"
      >
        <Share2 className="h-4 w-4" /> Share recap
      </button>
    </div>
  );
}
