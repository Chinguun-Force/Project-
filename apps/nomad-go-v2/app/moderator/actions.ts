"use server";

import {
  createClient as createServiceClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { getSupabaseConfig } from "@/utils/supabase/config";
import { isCompanyModerator } from "@/lib/auth/roles";
import { sendPushToUsers } from "@/utils/notifications/webPush";

export type ModeratorContext = {
  userId: string;
  tenantId: string;
  fullName: string | null;
  companyName: string | null;
};

async function requireModerator(): Promise<{
  ctx: ModeratorContext;
  supabase: SupabaseClient;
  service: SupabaseClient;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, tenant_id, full_name, tenants(name)")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!isCompanyModerator(profile?.role) || !profile?.tenant_id) {
    throw new Error(
      "You must be a company moderator with an assigned travel company.",
    );
  }

  const tenantJoin = profile.tenants as { name: string } | { name: string }[] | null;
  const companyName = Array.isArray(tenantJoin)
    ? tenantJoin[0]?.name ?? null
    : tenantJoin?.name ?? null;

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const { url } = getSupabaseConfig();
  const service = createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    ctx: {
      userId: user.id,
      tenantId: profile.tenant_id,
      fullName: profile.full_name,
      companyName,
    },
    supabase,
    service,
  };
}

export async function getModeratorContextAction(): Promise<ModeratorContext> {
  const { ctx } = await requireModerator();
  return ctx;
}

export async function getModeratorDashboardStatsAction() {
  const { ctx, supabase } = await requireModerator();
  const tenantId = ctx.tenantId;

  const [teamRes, tripsRes, roomsRes, activeRoomsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("role")
      .eq("tenant_id", tenantId),
    supabase.from("trips").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("rooms").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase
      .from("rooms")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
  ]);

  const team = teamRes.data ?? [];
  return {
    companyName: ctx.companyName,
    guides: team.filter((p) => p.role === "guide").length,
    moderators: team.filter((p) => p.role === "moderator").length,
    tripTemplates: tripsRes.count ?? 0,
    rooms: roomsRes.count ?? 0,
    activeRooms: activeRoomsRes.count ?? 0,
  };
}

export async function getModeratorTeamAction() {
  const { ctx, supabase } = await requireModerator();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, created_at")
    .eq("tenant_id", ctx.tenantId)
    .order("role")
    .order("full_name");

  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Send a hire invite to an admin-approved guide (must confirm before joining). */
export async function hireGuideAction(profileId: string) {
  const { ctx, supabase, service } = await requireModerator();

  const { data: guide, error: guideError } = await service
    .from("profiles")
    .select("id, role, tenant_id, full_name")
    .eq("id", profileId)
    .maybeSingle();

  if (guideError) throw new Error(guideError.message);
  if (!guide || guide.role !== "guide") {
    throw new Error("Only users with the guide role can be hired.");
  }
  if (guide.tenant_id) {
    throw new Error("This guide is already assigned to a travel company.");
  }

  const { data: existing } = await supabase
    .from("guide_hire_requests")
    .select("id")
    .eq("tenant_id", ctx.tenantId)
    .eq("guide_id", profileId)
    .eq("status", "pending")
    .maybeSingle();

  if (existing) {
    throw new Error("A pending invite was already sent to this guide.");
  }

  const { error } = await supabase.from("guide_hire_requests").insert({
    tenant_id: ctx.tenantId,
    guide_id: profileId,
    invited_by: ctx.userId,
    status: "pending",
  });

  if (error) throw new Error(error.message);

  await sendPushToUsers([profileId], {
    title: "Guide invitation",
    body: `${ctx.companyName ?? "A travel company"} invited you to join their team. Open your Guide panel to respond.`,
    url: "/guide",
    tag: `guide-hire-${ctx.tenantId}`,
  }).catch(() => undefined);

  revalidatePath("/moderator/team");
  return { success: true };
}

export async function cancelGuideHireAction(requestId: string) {
  const { ctx, supabase } = await requireModerator();

  const { error } = await supabase
    .from("guide_hire_requests")
    .update({
      status: "cancelled",
      responded_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("tenant_id", ctx.tenantId)
    .eq("status", "pending");

  if (error) throw new Error(error.message);
  revalidatePath("/moderator/team");
  return { success: true };
}

export async function getHireCandidatesAction() {
  const { ctx, service } = await requireModerator();

  const { data: pending } = await service
    .from("guide_hire_requests")
    .select("guide_id")
    .eq("tenant_id", ctx.tenantId)
    .eq("status", "pending");

  const pendingIds = new Set((pending ?? []).map((r) => r.guide_id));

  const { data: profiles, error } = await service
    .from("profiles")
    .select("id, role, full_name, tenant_id")
    .eq("role", "guide")
    .is("tenant_id", null)
    .order("full_name")
    .limit(50);

  if (error) throw new Error(error.message);

  const available = (profiles ?? []).filter((p) => !pendingIds.has(p.id));
  const ids = available.map((p) => p.id);
  if (ids.length === 0) return [];

  const { data: users } = await service
    .from("users")
    .select("id, email")
    .in("id", ids);

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]));

  return available.map((p) => ({
    id: p.id,
    full_name: p.full_name,
    email: emailById.get(p.id) ?? null,
  }));
}

export async function getModeratorPendingHiresAction() {
  const { ctx, supabase, service } = await requireModerator();

  const { data, error } = await supabase
    .from("guide_hire_requests")
    .select("id, guide_id, created_at, status")
    .eq("tenant_id", ctx.tenantId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  if (!data?.length) return [];

  const guideIds = data.map((r) => r.guide_id);
  const { data: profiles } = await service
    .from("profiles")
    .select("id, full_name")
    .in("id", guideIds);

  const { data: users } = await service
    .from("users")
    .select("id, email")
    .in("id", guideIds);

  const nameById = Object.fromEntries(
    (profiles ?? []).map((p) => [p.id, p.full_name ?? "Guide"]),
  );
  const emailById = Object.fromEntries(
    (users ?? []).map((u) => [u.id, u.email ?? null]),
  );

  return data.map((r) => ({
    id: r.id,
    guide_id: r.guide_id,
    guide_name: nameById[r.guide_id] ?? "Guide",
    guide_email: emailById[r.guide_id] ?? null,
    created_at: r.created_at,
  }));
}

export async function getModeratorTripsAction() {
  const { ctx, supabase } = await requireModerator();
  const { data, error } = await supabase
    .from("trips")
    .select(
      "id, title, description, image_url, price, duration_days, location, is_published, created_at",
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createTripTemplateAction(payload: {
  title: string;
  description?: string;
  imageUrl?: string;
  price?: number;
  durationDays?: number;
  location?: string;
  isPublished?: boolean;
}) {
  const { ctx, supabase } = await requireModerator();
  const title = payload.title.trim();
  if (!title) throw new Error("Trip title is required");

  const { data: created, error } = await supabase.from("trips").insert({
    tenant_id: ctx.tenantId,
    title,
    description: payload.description?.trim() || null,
    image_url: payload.imageUrl?.trim() || null,
    price: payload.price ?? null,
    duration_days: payload.durationDays ?? null,
    location: payload.location?.trim() || null,
    is_published: payload.isPublished ?? false,
  }).select("id").single();

  if (error) throw new Error(error.message);
  await syncTripDays(supabase, created.id, payload.durationDays ?? 1);
  revalidatePath("/moderator/templates");
  revalidatePath("/moderator");
  revalidatePath("/tours");
  return { success: true };
}

export async function updateTripMarketplaceAction(
  tripId: string,
  payload: {
    title?: string;
    description?: string;
    imageUrl?: string;
    price?: number;
    durationDays?: number;
    location?: string;
    isPublished?: boolean;
  },
) {
  const { supabase } = await requireModerator();

  // Sync days first so a refused shortening leaves duration_days unchanged.
  if (payload.durationDays !== undefined && payload.durationDays > 0) {
    await syncTripDays(supabase, tripId, payload.durationDays);
  }

  const { error } = await supabase
    .from("trips")
    .update({
      ...(payload.title !== undefined && { title: payload.title.trim() }),
      ...(payload.description !== undefined && {
        description: payload.description.trim() || null,
      }),
      ...(payload.imageUrl !== undefined && {
        image_url: payload.imageUrl.trim() || null,
      }),
      ...(payload.price !== undefined && { price: payload.price }),
      ...(payload.durationDays !== undefined && {
        duration_days: payload.durationDays,
      }),
      ...(payload.location !== undefined && {
        location: payload.location.trim() || null,
      }),
      ...(payload.isPublished !== undefined && {
        is_published: payload.isPublished,
      }),
    })
    .eq("id", tripId);

  if (error) throw new Error(error.message);
  revalidatePath("/moderator/templates");
  revalidatePath("/tours");
  return { success: true };
}

export type TripDay = { day_number: number; title: string; location: string | null };
export type TripActivity = {
  id: string;
  name: string;
  day_number: number;
  start_time: string | null;
  description: string | null;
  default_sequence_order: number;
};

const MAX_TRIP_DAYS = 60;

/** Make sure Day 1..count rows exist. Extra days are removed only when they are empty. */
async function syncTripDays(supabase: SupabaseClient, tripId: string, count: number) {
  const target = Math.min(Math.max(Math.floor(count), 1), MAX_TRIP_DAYS);
  const rows = Array.from({ length: target }, (_, i) => ({
    trip_id: tripId,
    day_number: i + 1,
    title: `Day ${i + 1}`,
  }));
  const { error } = await supabase
    .from("trip_days")
    .upsert(rows, { onConflict: "trip_id,day_number", ignoreDuplicates: true });
  if (error) throw new Error(error.message);

  const { data: busy } = await supabase
    .from("master_activities")
    .select("day_number")
    .eq("trip_id", tripId)
    .gt("day_number", target);
  if ((busy ?? []).length > 0) {
    throw new Error(
      `Days after Day ${target} still have activities. Move or delete them before shortening the trip.`,
    );
  }
  const { error: delError } = await supabase
    .from("trip_days")
    .delete()
    .eq("trip_id", tripId)
    .gt("day_number", target);
  if (delError) throw new Error(delError.message);
}

export async function getTripItineraryAction(tripId: string) {
  const { supabase } = await requireModerator();
  const [daysRes, actsRes] = await Promise.all([
    supabase
      .from("trip_days")
      .select("day_number, title, location")
      .eq("trip_id", tripId)
      .order("day_number"),
    supabase
      .from("master_activities")
      .select("id, name, day_number, start_time, description, default_sequence_order")
      .eq("trip_id", tripId)
      .order("day_number")
      .order("default_sequence_order"),
  ]);
  if (daysRes.error) throw new Error(daysRes.error.message);
  if (actsRes.error) throw new Error(actsRes.error.message);
  return {
    days: (daysRes.data ?? []) as TripDay[],
    activities: (actsRes.data ?? []) as TripActivity[],
  };
}

export async function updateTripDayAction(
  tripId: string,
  dayNumber: number,
  payload: { title: string; location?: string },
) {
  const { supabase } = await requireModerator();
  const { error } = await supabase.from("trip_days").upsert(
    {
      trip_id: tripId,
      day_number: dayNumber,
      title: payload.title.trim() || `Day ${dayNumber}`,
      location: payload.location?.trim() || null,
    },
    { onConflict: "trip_id,day_number" },
  );
  if (error) throw new Error(error.message);
  revalidatePath("/tours");
  return { success: true };
}

export async function addTripActivityAction(payload: {
  tripId: string;
  dayNumber: number;
  name: string;
  startTime?: string;
  description?: string;
}) {
  const { supabase } = await requireModerator();
  const name = payload.name.trim();
  if (!name) throw new Error("Activity name is required");

  // default_sequence_order is unique per trip, so append after the current last one.
  const { data: last } = await supabase
    .from("master_activities")
    .select("default_sequence_order")
    .eq("trip_id", payload.tripId)
    .order("default_sequence_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("master_activities").insert({
    trip_id: payload.tripId,
    name,
    day_number: payload.dayNumber,
    start_time: payload.startTime?.trim() || null,
    description: payload.description?.trim() || null,
    default_sequence_order: (last?.default_sequence_order ?? -1) + 1,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/moderator/templates");
  return { success: true };
}

export async function updateTripActivityAction(
  activityId: string,
  payload: { name?: string; dayNumber?: number; startTime?: string; description?: string },
) {
  const { supabase } = await requireModerator();
  const { error } = await supabase
    .from("master_activities")
    .update({
      ...(payload.name !== undefined && { name: payload.name.trim() }),
      ...(payload.dayNumber !== undefined && { day_number: payload.dayNumber }),
      ...(payload.startTime !== undefined && { start_time: payload.startTime.trim() || null }),
      ...(payload.description !== undefined && {
        description: payload.description.trim() || null,
      }),
    })
    .eq("id", activityId);
  if (error) throw new Error(error.message);
  revalidatePath("/moderator/templates");
  return { success: true };
}

export async function deleteTripActivityAction(activityId: string) {
  const { supabase } = await requireModerator();
  const { error } = await supabase.from("master_activities").delete().eq("id", activityId);
  if (error) throw new Error(error.message);
  revalidatePath("/moderator/templates");
  return { success: true };
}

/** Global sightseeing catalog (gamification POIs). */
export async function getCatalogMissionsAction() {
  const { supabase } = await requireModerator();
  const { data, error } = await supabase
    .from("missions")
    .select("id, title, description, image_url, xp_reward, latitude, longitude, radius_meters")
    .order("title");

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getTripMissionsAction(tripId: string) {
  const { supabase } = await requireModerator();
  const { data, error } = await supabase
    .from("trip_missions")
    .select(
      "mission_id, missions(id, title, description, image_url, xp_reward, radius_meters)",
    )
    .eq("trip_id", tripId);

  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => row.missions)
    .filter(Boolean);
}

export async function addTripMissionAction(tripId: string, missionId: string) {
  const { supabase } = await requireModerator();
  const { error } = await supabase.from("trip_missions").insert({
    trip_id: tripId,
    mission_id: missionId,
  });

  if (error) throw new Error(error.message);
  revalidatePath("/moderator/templates");
  return { success: true };
}

export async function removeTripMissionAction(tripId: string, missionId: string) {
  const { supabase } = await requireModerator();
  const { error } = await supabase
    .from("trip_missions")
    .delete()
    .eq("trip_id", tripId)
    .eq("mission_id", missionId);

  if (error) throw new Error(error.message);
  revalidatePath("/moderator/templates");
  return { success: true };
}

export async function getCompanyGuidesAction() {
  const { ctx, supabase } = await requireModerator();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("tenant_id", ctx.tenantId)
    .eq("role", "guide")
    .order("full_name");

  if (error) throw new Error(error.message);
  return data ?? [];
}

export type ModeratorRoomMember = {
  profile_id: string;
  name: string;
  joined_at: string;
  /** Joined within the last 24 h — only then can a moderator remove them (billing). */
  removable: boolean;
};

export type ModeratorRoom = {
  id: string;
  room_code: string;
  status: "active" | "archived";
  created_at: string;
  start_date: string | null;
  guide_id: string | null;
  guide_name: string | null;
  trip_id: string;
  trips: { title?: string } | null;
  activities_total: number;
  activities_done: number;
  activities_skipped: number;
  current: string | null;
  last_update: string | null;
  members: ModeratorRoomMember[];
};

const MEMBER_REMOVE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Company rooms with live progress and travelers. Service client, always scoped to the moderator's tenant. */
export async function getModeratorRoomsAction(): Promise<ModeratorRoom[]> {
  const { ctx, service } = await requireModerator();
  const { data, error } = await service
    .from("rooms")
    .select(
      "id, room_code, status, created_at, updated_at, start_date, guide_id, trip_id, trips(title), " +
        "room_activities(name, status, day_number, sequence_order, updated_at), " +
        "room_members(profile_id, joined_at)",
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  type Row = {
    id: string;
    room_code: string;
    status: "active" | "archived";
    created_at: string;
    updated_at: string | null;
    start_date: string | null;
    guide_id: string | null;
    trip_id: string;
    trips: { title?: string } | { title?: string }[] | null;
    room_activities: { name: string; status: string; day_number: number | null; sequence_order: number; updated_at: string | null }[] | null;
    room_members: { profile_id: string; joined_at: string }[] | null;
  };
  const rows = (data ?? []) as unknown as Row[];

  const peopleIds = [
    ...new Set(
      rows.flatMap((r) => [r.guide_id, ...(r.room_members ?? []).map((m) => m.profile_id)]).filter(Boolean),
    ),
  ] as string[];
  const names: Record<string, string> = {};
  if (peopleIds.length > 0) {
    const [{ data: profiles }, { data: users }] = await Promise.all([
      service.from("profiles").select("id, full_name").in("id", peopleIds),
      service.from("users").select("id, full_name, email").in("id", peopleIds),
    ]);
    for (const p of profiles ?? []) if (p.full_name) names[p.id] = p.full_name;
    for (const u of users ?? []) {
      const n = (u.full_name as string | null)?.trim() || (u.email as string | null)?.split("@")[0];
      if (n && !names[u.id]) names[u.id] = n;
    }
  }

  const now = Date.now();
  return rows.map((r) => {
    const acts = r.room_activities ?? [];
    const current = [...acts]
      .filter((a) => a.status === "in_progress")
      .sort((a, b) => (a.day_number ?? 0) - (b.day_number ?? 0) || a.sequence_order - b.sequence_order)[0];
    const lastUpdate = [r.updated_at, ...acts.map((a) => a.updated_at)]
      .filter(Boolean)
      .sort()
      .pop() ?? null;
    return {
      id: r.id,
      room_code: r.room_code,
      status: r.status,
      created_at: r.created_at,
      start_date: r.start_date,
      guide_id: r.guide_id,
      guide_name: r.guide_id ? names[r.guide_id] ?? null : null,
      trip_id: r.trip_id,
      trips: (Array.isArray(r.trips) ? r.trips[0] : r.trips) ?? null,
      activities_total: acts.length,
      activities_done: acts.filter((a) => a.status === "completed").length,
      activities_skipped: acts.filter((a) => a.status === "skipped").length,
      current: current?.name ?? null,
      last_update: lastUpdate,
      members: (r.room_members ?? [])
        .map((m) => ({
          profile_id: m.profile_id,
          name: names[m.profile_id] ?? "Traveler",
          joined_at: m.joined_at,
          removable: r.status === "active" && now - new Date(m.joined_at).getTime() < MEMBER_REMOVE_WINDOW_MS,
        }))
        .sort((a, b) => a.joined_at.localeCompare(b.joined_at)),
    };
  });
}

/**
 * Remove a traveler who joined the wrong group by mistake. Allowed only within 24 h of
 * joining and while the room is active. Billing is decided in the DB, not here: the
 * seat in `billable_seats` is voided only if the trip hadn't started and the traveler
 * completed nothing (trigger room_members_void_billable_seat).
 */
export async function removeRoomMemberAction(roomId: string, profileId: string) {
  const { ctx, service } = await requireModerator();

  const { data: room, error: roomError } = await service
    .from("rooms")
    .select("id, status, tenant_id")
    .eq("id", roomId)
    .maybeSingle();
  if (roomError) throw new Error(roomError.message);
  if (!room || room.tenant_id !== ctx.tenantId) throw new Error("Room not found");
  if (room.status !== "active") throw new Error("This trip has finished — travelers can't be removed.");

  const { data: member } = await service
    .from("room_members")
    .select("id, joined_at")
    .eq("room_id", roomId)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (!member) throw new Error("Traveler is not in this room");
  if (Date.now() - new Date(member.joined_at).getTime() >= MEMBER_REMOVE_WINDOW_MS) {
    throw new Error("Travelers can only be removed within 24 hours of joining.");
  }

  const { error } = await service.from("room_members").delete().eq("id", member.id);
  if (error) throw new Error(error.message);

  revalidatePath("/moderator/rooms");
  return { success: true as const };
}

export async function createRoomAction(payload: {
  tripId: string;
  guideId: string | null;
  roomCode: string;
  /** First day of the departure (YYYY-MM-DD), used to show "today" on the itinerary. */
  startDate?: string | null;
}) {
  const { ctx, supabase } = await requireModerator();
  const roomCode = payload.roomCode.trim().toUpperCase();
  if (!roomCode) throw new Error("Room code is required");

  const { error } = await supabase.from("rooms").insert({
    tenant_id: ctx.tenantId,
    trip_id: payload.tripId,
    guide_id: payload.guideId || null,
    room_code: roomCode,
    status: "active",
    start_date: payload.startDate || null,
  });

  if (error) throw new Error(error.message);
  revalidatePath("/moderator/rooms");
  revalidatePath("/moderator");
  return { success: true };
}

export type TenantProfile = {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  contact_email: string | null;
  website: string | null;
  location: string | null;
};

export async function getTenantProfileAction(): Promise<TenantProfile> {
  const { ctx, supabase } = await requireModerator();
  const { data, error } = await supabase
    .from("tenants")
    .select("id, name, description, logo_url, contact_email, website, location")
    .eq("id", ctx.tenantId)
    .single();

  if (error) throw new Error(error.message);
  return data as TenantProfile;
}

export async function updateTenantProfileAction(payload: {
  name: string;
  description?: string;
  logoUrl?: string | null;
  contactEmail?: string | null;
  website?: string | null;
  location?: string | null;
}) {
  const { ctx, supabase } = await requireModerator();
  const name = payload.name.trim();
  if (!name) throw new Error("Company name is required");

  const { error } = await supabase
    .from("tenants")
    .update({
      name,
      description: payload.description?.trim() || null,
      logo_url: payload.logoUrl?.trim() || null,
      contact_email: payload.contactEmail?.trim() || null,
      website: payload.website?.trim() || null,
      location: payload.location?.trim() || null,
    })
    .eq("id", ctx.tenantId);

  if (error) throw new Error(error.message);

  revalidatePath("/moderator/company");
  revalidatePath("/moderator");
  revalidatePath("/tours");
  revalidatePath("/admin");
  return { success: true };
}
