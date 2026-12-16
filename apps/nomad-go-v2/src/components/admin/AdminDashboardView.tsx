"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BellRing,
  Building2,
  Compass,
  ImageOff,
  MapPinOff,
  MessageSquare,
  RefreshCw,
  Route,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  FileText,
  MailWarning,
  LogIn,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AdminDashboard, AdminDashboardEvent, AdminDashboardRoom } from "@/lib/admin/dashboardTypes";

/* Chart series colours — validated for the dark surface (#172033) with the dataviz validator. */
const SERIES = { missions: "#6AA832", quests: "#3B9FE0" } as const;

function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Card({ title, icon: Icon, children, className = "" }: {
  title: string; icon?: LucideIcon; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-nomad-line bg-nomad-surface p-4 ${className}`}>
      <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-nomad-muted">
        {Icon && <Icon className="h-3.5 w-3.5" />} {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Kpi({ icon: Icon, label, value, sub, tint = "text-nomad-lime", index }: {
  icon: LucideIcon; label: string; value: string | number; sub?: string; tint?: string; index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="rounded-2xl border border-nomad-line bg-nomad-surface p-4"
    >
      <Icon className={`h-4 w-4 ${tint}`} />
      <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-xs text-nomad-muted">{label}</p>
      {sub && <p className="mt-1 text-xs tabular-nums text-nomad-muted/80">{sub}</p>}
    </motion.div>
  );
}

/* ── 14-day activity chart: stacked bars (missions + quests), hover tooltip ── */
function ActivityChart({ series }: { series: AdminDashboard["engagement"]["series"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...series.map((d) => d.missions + d.quests));
  const H = 120;
  const allZero = series.every((d) => d.missions + d.quests === 0);
  const fmt = (day: string) =>
    new Date(`${day}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-xs text-nomad-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.missions }} /> Missions
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.quests }} /> Quests
        </span>
        {hover !== null && (
          <span className="ml-auto tabular-nums text-foreground">
            {fmt(series[hover].day)} · {series[hover].missions} missions · {series[hover].quests} quests ·{" "}
            {series[hover].signups} signups
          </span>
        )}
      </div>
      <div className="relative" style={{ height: H }}>
        {/* recessive baseline + mid grid */}
        <div className="absolute inset-x-0 bottom-0 border-t border-nomad-line" />
        <div className="absolute inset-x-0 border-t border-dashed border-nomad-line/50" style={{ bottom: H / 2 }} />
        <span className="absolute -top-1 right-0 text-[10px] tabular-nums text-nomad-muted">{max}</span>
        {allZero && (
          <p className="absolute inset-0 flex items-center justify-center text-xs text-nomad-muted">
            No completions in the last 14 days
          </p>
        )}
        <div className="absolute inset-0 flex items-end gap-1">
          {series.map((d, i) => {
            const mh = (d.missions / max) * (H - 8);
            const qh = (d.quests / max) * (H - 8);
            return (
              <div
                key={d.day}
                className="flex h-full flex-1 cursor-default flex-col justify-end"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
              >
                <div className={`flex flex-col justify-end gap-[2px] rounded-t transition-opacity ${hover !== null && hover !== i ? "opacity-50" : ""}`}>
                  {qh > 0 && <div className="rounded-t" style={{ height: qh, background: SERIES.quests }} />}
                  {mh > 0 && (
                    <div className={qh > 0 ? "" : "rounded-t"} style={{ height: mh, background: SERIES.missions }} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-nomad-muted">
        <span>{fmt(series[0]?.day ?? "")}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function dayLabel(r: AdminDashboardRoom) {
  if (r.status === "archived") return "Finished";
  if (r.day === null) return "No start date";
  if (r.day < 1) return `Starts in ${1 - r.day} d`;
  return `Day ${r.day}`;
}

/** A trip is running (day ≥ 1) but nothing changed for a day — guide may be offline or stuck. */
function isStale(r: AdminDashboardRoom, now: number) {
  if (r.status !== "active" || r.day === null || r.day < 1 || !r.last_update) return false;
  return now - new Date(r.last_update).getTime() > 24 * 3600 * 1000;
}

function RoomRow({ r, now }: { r: AdminDashboardRoom; now: number }) {
  const done = r.activities_total ? (r.activities_done / r.activities_total) * 100 : 0;
  const skipped = r.activities_total ? (r.activities_skipped / r.activities_total) * 100 : 0;
  const stale = isStale(r, now);
  return (
    <li className="rounded-xl border border-nomad-line/70 bg-nomad-bg/40 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="rounded-md bg-nomad-line px-2 py-0.5 font-mono text-xs font-bold text-foreground">{r.code}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{r.trip}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            r.status === "archived"
              ? "bg-nomad-line text-nomad-muted"
              : stale
                ? "bg-[#F2994A]/15 text-[#F2994A]"
                : "bg-nomad-lime/15 text-nomad-lime"
          }`}
        >
          {stale ? "No updates 24 h+" : dayLabel(r)}
        </span>
      </div>
      <p className="mt-1 text-xs text-nomad-muted">
        {r.company ?? "No company"} · Guide {r.guide ?? "—"} · {r.members} {r.members === 1 ? "traveler" : "travelers"}
      </p>
      <div className="mt-2 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-nomad-line">
        <div className="h-full rounded-full bg-nomad-lime" style={{ width: `${done}%` }} />
        {skipped > 0 && <div className="h-full rounded-full bg-nomad-muted/60" style={{ width: `${skipped}%` }} />}
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-[11px] text-nomad-muted">
        <span className="tabular-nums">
          {r.activities_done}/{r.activities_total} done{r.activities_skipped > 0 ? ` · ${r.activities_skipped} skipped` : ""}
          {r.current ? ` · Now: ${r.current}` : ""}
        </span>
        <span>Updated {timeAgo(r.last_update, now)}</span>
      </div>
    </li>
  );
}

const EVENT_META: Record<AdminDashboardEvent["kind"], { icon: LucideIcon; tint: string; verb: string }> = {
  signup: { icon: UserPlus, tint: "text-nomad-sky", verb: "signed up as" },
  mission: { icon: Compass, tint: "text-nomad-lime", verb: "completed mission" },
  quest: { icon: Swords, tint: "text-nomad-sky", verb: "completed quest" },
  join: { icon: LogIn, tint: "text-[#F2994A]", verb: "joined" },
};

function Feed({ events, now }: { events: AdminDashboardEvent[]; now: number }) {
  if (events.length === 0) return <p className="text-sm text-nomad-muted">Nothing yet.</p>;
  return (
    <ul className="space-y-2.5">
      {events.slice(0, 25).map((e, i) => {
        const meta = EVENT_META[e.kind];
        return (
          <li key={`${e.kind}-${e.at}-${i}`} className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-nomad-line">
              <meta.icon className={`h-3.5 w-3.5 ${meta.tint}`} />
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug">
              <span className="font-semibold text-foreground">{e.user}</span>{" "}
              <span className="text-nomad-muted">{meta.verb}</span>{" "}
              <span className="text-foreground">{e.detail}</span>
              {e.xp ? <span className="ml-1 font-mono text-xs text-nomad-lime">+{e.xp} XP</span> : null}
            </span>
            <span className="shrink-0 text-[11px] text-nomad-muted">{timeAgo(e.at, now)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function AdminDashboardView({
  data,
  refreshing,
  onRefresh,
  now,
}: {
  data: AdminDashboard;
  refreshing: boolean;
  onRefresh: () => void;
  now: number;
}) {
  const { users, content, engagement, rooms, companies, recent, top_users, feedbacks } = data;
  const activeRooms = rooms.list.filter((r) => r.status === "active");
  const finishedRooms = rooms.list.filter((r) => r.status === "archived");
  const staleRooms = activeRooms.filter((r) => isStale(r, now)).length;

  const alerts = [
    staleRooms > 0 && { icon: AlertTriangle, text: `${staleRooms} running ${staleRooms === 1 ? "trip has" : "trips have"} no updates for 24 h+` },
    content.missions_no_pin > 0 && { icon: MapPinOff, text: `${content.missions_no_pin} missions without a map pin (can't be completed)` },
    content.missions_no_image > 0 && { icon: ImageOff, text: `${content.missions_no_image} missions without an image` },
    content.missions_no_content > 0 && { icon: FileText, text: `${content.missions_no_content} missions without learning content` },
    users.unconfirmed > 0 && { icon: MailWarning, text: `${users.unconfirmed} ${users.unconfirmed === 1 ? "account hasn't" : "accounts haven't"} confirmed email` },
  ].filter(Boolean) as { icon: LucideIcon; text: string }[];

  const kpis = [
    { icon: Users, label: "Users", value: users.total, sub: `+${users.signups_7d} this week`, tint: "text-nomad-sky" },
    { icon: Activity, label: "Signed in · 24 h", value: users.active_24h, sub: `${users.active_7d} in 7 days`, tint: "text-nomad-sky" },
    { icon: Route, label: "Travelers on a trip", value: rooms.travelers_on_trip, sub: `${rooms.active} active ${rooms.active === 1 ? "room" : "rooms"}`, tint: "text-nomad-lime" },
    { icon: Compass, label: "Missions done · today", value: engagement.missions_today, sub: `${engagement.missions_7d} in 7 days · ${engagement.missions_total} all time`, tint: "text-nomad-lime" },
    { icon: Swords, label: "Quests done · 7 days", value: engagement.quests_7d, sub: `${engagement.quests_total} all time`, tint: "text-nomad-lime" },
    { icon: Sparkles, label: "XP earned · 7 days", value: engagement.xp_7d.toLocaleString(), tint: "text-nomad-lime" },
    { icon: BellRing, label: "Push subscribers", value: users.push_subscribers, sub: `of ${users.total} users`, tint: "text-nomad-sky" },
    { icon: MessageSquare, label: "Feedback", value: engagement.feedbacks, tint: "text-nomad-sky" },
  ];

  const roleOrder = ["tourist", "guide", "moderator", "admin"];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-12 pt-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-sm text-nomad-muted">
            Live overview of Nomad-Go · updated {timeAgo(data.generated_at, now)}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 rounded-xl border border-nomad-line bg-nomad-surface px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-nomad-lime/50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </button>
      </header>

      {alerts.length > 0 && (
        <section className="mt-4 rounded-2xl border border-[#F2994A]/30 bg-[#F2994A]/5 p-3">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#F2994A]">Needs attention</h2>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {alerts.map((a) => (
              <li key={a.text} className="flex items-center gap-2 rounded-lg px-1 py-1 text-sm text-foreground">
                <a.icon className="h-4 w-4 shrink-0 text-[#F2994A]" /> {a.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        {kpis.map((k, i) => (
          <Kpi key={k.label} index={i} {...k} />
        ))}
      </section>

      <Card title="Completions · last 14 days" icon={Activity} className="mt-4">
        <ActivityChart series={engagement.series} />
      </Card>

      <Card title={`Trips in progress · ${activeRooms.length}`} icon={Route} className="mt-4">
        {activeRooms.length === 0 ? (
          <p className="text-sm text-nomad-muted">No active rooms.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {activeRooms.map((r) => (
              <RoomRow key={r.id} r={r} now={now} />
            ))}
          </ul>
        )}
        {finishedRooms.length > 0 && (
          <>
            <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wider text-nomad-muted">
              Finished in the last 14 days
            </p>
            <ul className="grid gap-2 md:grid-cols-2">
              {finishedRooms.map((r) => (
                <RoomRow key={r.id} r={r} now={now} />
              ))}
            </ul>
          </>
        )}
      </Card>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-5">
        <Card title="Recent activity" icon={Activity} className="lg:col-span-3">
          <Feed events={recent} now={now} />
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Companies" icon={Building2}>
            {companies.length === 0 ? (
              <p className="text-sm text-nomad-muted">No companies yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {companies.map((c) => (
                  <li key={c.id}>
                    <p className="text-sm font-semibold text-foreground">{c.name}</p>
                    <p className="text-xs tabular-nums text-nomad-muted">
                      {c.trips_published}/{c.trips} trips published · {c.active_rooms} active rooms · {c.travelers} travelers ·{" "}
                      {c.moderators} mod · {c.guides} guides
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Users by role" icon={Users}>
            <ul className="grid grid-cols-2 gap-2">
              {roleOrder.map((role) => (
                <li key={role} className="rounded-xl bg-nomad-bg/50 px-3 py-2">
                  <p className="text-lg font-bold tabular-nums text-foreground">{users.by_role[role] ?? 0}</p>
                  <p className="text-xs capitalize text-nomad-muted">{role}s</p>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Content" icon={FileText}>
            <ul className="space-y-1.5 text-sm">
              <li className="flex justify-between"><span className="text-nomad-muted">Missions</span><span className="tabular-nums text-foreground">{content.missions}</span></li>
              <li className="flex justify-between"><span className="text-nomad-muted">Quests (active)</span><span className="tabular-nums text-foreground">{content.quests_active}/{content.quests}</span></li>
              <li className="flex justify-between"><span className="text-nomad-muted">Trips published</span><span className="tabular-nums text-foreground">{content.trips_published}/{content.trips}</span></li>
            </ul>
          </Card>

          <Card title="Top explorers" icon={Trophy}>
            <ol className="space-y-1.5">
              {top_users.map((u, i) => (
                <li key={`${u.name}-${i}`} className="flex items-center gap-2 text-sm">
                  <span className="w-4 text-center font-mono text-xs text-nomad-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-foreground">{u.name}</span>
                  <span className="text-xs capitalize text-nomad-muted">{u.role}</span>
                  <span className="font-mono text-xs tabular-nums text-nomad-lime">{(u.xp ?? 0).toLocaleString()} XP</span>
                </li>
              ))}
            </ol>
          </Card>

          {feedbacks.length > 0 && (
            <Card title="Latest feedback" icon={MessageSquare}>
              <ul className="space-y-2">
                {feedbacks.map((f, i) => (
                  <li key={i} className="text-sm">
                    <p className="text-foreground">
                      {f.rating ? `${"★".repeat(f.rating)} ` : ""}
                      {f.text || "—"}
                    </p>
                    <p className="text-[11px] text-nomad-muted">{f.user ?? "Anonymous"} · {timeAgo(f.at, now)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
