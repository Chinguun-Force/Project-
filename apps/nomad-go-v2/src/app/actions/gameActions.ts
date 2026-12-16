'use server'
import { createClient } from '@/utils/supabase/server'
import {
  extractMissionsFromTripJoin,
  formatTourCardMissions,
} from '@/lib/tours/formatTourCard'
import { mapRoomToActiveExpedition } from '@/lib/expedition/mapRoomToDashboard'
import { mergeDays, type ItineraryDay } from '@/lib/tours/itineraryDay'
import { sendPushToUsers } from '@/utils/notifications/webPush'
import { MISSION_DWELL_MINUTES } from '@/lib/missionDwell'
import { applyRewards, claimDailyCheckinForUser } from '@/lib/rewards/grantRewards'
import type { RoomRecap } from '@/lib/expedition/recap'

/**
 * Exported functions in this file are public POST endpoints: a browser can call them
 * with any arguments. Never trust a `userId` argument — check it against the session.
 */
async function isSessionUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  claimedUserId: string,
): Promise<boolean> {
  if (!claimedUserId) return false
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return Boolean(user && user.id === claimedUserId)
}

type TenantJoinRow = {
  name?: string
  logo_url?: string | null
  description?: string | null
  location?: string | null
  website?: string | null
  contact_email?: string | null
}

export type MarketplaceCompany = {
  id: string
  name: string
  description: string | null
  logoUrl: string | null
  location: string | null
  website: string | null
  contactEmail: string | null
}

function parseTenantJoin(raw: unknown): TenantJoinRow | null {
  if (!raw) return null
  return (Array.isArray(raw) ? raw[0] : raw) as TenantJoinRow
}

function marketplaceCompanyFromTenant(
  tenantId: string,
  tenant: TenantJoinRow | null,
): MarketplaceCompany | null {
  if (!tenant?.name) return null
  return {
    id: tenantId,
    name: tenant.name,
    description: tenant.description ?? null,
    logoUrl: tenant.logo_url ?? null,
    location: tenant.location ?? null,
    website: tenant.website ?? null,
    contactEmail: tenant.contact_email ?? null,
  }
}
export async function getMissionsAction() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('missions')
    .select('*')
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error("⛔ Supabase Error inside getMissionsAction:", error.message)
    return []
  }
  return data || []
}

/** Mission IDs the user has already completed (hidden from the mission tab). */
export async function getCompletedMissionIdsAction(userId: string): Promise<string[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('user_missions')
    .select('mission_id')
    .eq('user_id', userId)

  if (error) {
    console.error('⛔ getCompletedMissionIdsAction:', error.message)
    return []
  }
  return (data ?? []).map((r) => r.mission_id as string)
}

/**
 * Push when the tourist enters a sight geofence — reminds them to dwell to complete.
 */
export async function notifyMissionRadiusEnteredAction(userId: string, missionId: string) {
  if (!userId || !missionId) return { success: false }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.id !== userId) return { success: false }

  const { data: mission, error } = await supabase
    .from('missions')
    .select('title, xp_reward')
    .eq('id', missionId)
    .maybeSingle()

  if (error || !mission) return { success: false }

  const title = mission.title ?? 'this sight'
  const xpReward = Number(mission.xp_reward ?? 0)
  const xpHint = xpReward > 0 ? ` and earn +${xpReward} XP` : ''

  await sendPushToUsers([userId], {
    title: `You entered ${title}`,
    body: `Stay ${MISSION_DWELL_MINUTES} minutes inside the area to complete this sight${xpHint}.`,
    url: '/missions',
    tag: `mission-enter-${missionId}`,
  }).catch(() => undefined)

  return { success: true }
}

/** One-time nudge to open the Quests tab (sent on first sight geofence entry). */
export async function notifyQuestsIntroAction(userId: string) {
  if (!userId) return { success: false }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.id !== userId) return { success: false }

  await sendPushToUsers([userId], {
    title: 'Get to know your quests',
    body: 'Open Quests to try photo, quiz, and check-in challenges on your expedition.',
    url: '/quests',
    tag: 'quests-intro',
  }).catch(() => undefined)

  return { success: true }
}

/**
 * Complete a mission after a verified geofence dwell (10 min in radius).
 * Idempotent: unique(user_id, mission_id) prevents double XP grants.
 */
export async function completeMissionAction(userId: string, missionId: string) {
  if (!userId || !missionId) {
    return { success: false, error: 'Missing user or mission id' }
  }
  const supabase = await createClient()
  if (!(await isSessionUser(supabase, userId))) {
    return { success: false, error: 'Unauthorized' }
  }

  const { data: mission, error: missionError } = await supabase
    .from('missions')
    .select('id, xp_reward, title')
    .eq('id', missionId)
    .single()

  if (missionError || !mission) {
    return { success: false, error: 'Mission not found' }
  }

  const xpReward = Number(mission.xp_reward ?? 0)

  // Guard against double completion before granting XP.
  const { data: existing } = await supabase
    .from('user_missions')
    .select('id')
    .eq('user_id', userId)
    .eq('mission_id', missionId)
    .maybeSingle()

  if (existing) {
    return { success: false, error: 'Mission already completed', alreadyCompleted: true }
  }

  const { error: insertError } = await supabase
    .from('user_missions')
    .insert({
      user_id: userId,
      mission_id: missionId,
      status: 'completed',
      xp_awarded: xpReward,
    })

  if (insertError) {
    // Unique violation = a concurrent completion already landed; treat as done.
    if (insertError.code === '23505') {
      return { success: false, error: 'Mission already completed', alreadyCompleted: true }
    }
    console.error('⛔ completeMissionAction insert:', insertError.message)
    return { success: false, error: 'Failed to record mission completion' }
  }

  const reward = await applyRewards(supabase, userId, xpReward, 0)

  // Best-effort push (valuable when geofence dwell auto-completes in background).
  await sendPushToUsers([userId], {
    title: "Mission complete! 🎉",
    body: `${mission.title ?? "Mission"} cleared — +${xpReward} XP earned.`,
    url: "/missions",
    tag: "mission-complete",
  })

  return { ...reward, xpReward }
}

/** Published trip templates that include a given mission/sight. */
export async function getToursForMissionAction(missionId: string) {
  const supabase = await createClient()

  const { data: tripLinks, error: tripError } = await supabase
    .from('trip_missions')
    .select('trip_id, trips(id, title, description, tenant_id, tenants(name))')
    .eq('mission_id', missionId)

  if (tripError) {
    console.error('⛔ getToursForMissionAction trips:', tripError.message)
  }

  const tripTemplates = (tripLinks ?? []).flatMap((row) => {
    const raw = row.trips as unknown
    const trip = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null
    if (!trip || typeof trip.id !== 'string' || typeof trip.title !== 'string') {
      return []
    }
    const tenantJoin = trip.tenants as { name: string } | { name: string }[] | null | undefined
    const companyName = Array.isArray(tenantJoin)
      ? tenantJoin[0]?.name
      : tenantJoin?.name ?? null
    return [{
      type: 'trip' as const,
      id: trip.id,
      name: trip.title,
      description: typeof trip.description === 'string' ? trip.description : null,
      companyName,
    }]
  })

  return { tripTemplates }
}

/** Sights linked to a trip template (for room/trip detail). */
export async function getMissionsForTripAction(tripId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('trip_missions')
    .select('missions(*)')
    .eq('trip_id', tripId)

  if (error) {
    console.error('⛔ getMissionsForTripAction:', error.message)
    return []
  }
  return (data ?? []).map((r) => r.missions).filter(Boolean)
}

// 2. Fetch All Quests (Casual + Location Locked)
export async function getQuestsAction() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('quests')
    .select('*')
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error("⛔ Supabase Error inside getQuestsAction:", error.message)
    return []
  }
  return data || []
}

// 3. Marketplace: published trip templates only
export async function getToursAction() {
  const supabase = await createClient()

  const tripsRes = await supabase
    .from('trips')
    .select(
      `
        id,
        title,
        description,
        image_url,
        price,
        duration_days,
        location,
        created_at,
        tenant_id,
        tenants ( name, logo_url, description, location, website, contact_email ),
        trip_missions (
          missions ( id, title, image_url, xp_reward )
        )
      `,
    )
    .eq('is_published', true)
    .order('created_at', { ascending: false })

  if (tripsRes.error) {
    console.error('⛔ getToursAction trips:', tripsRes.error.message)
  }

  const tripCards = (tripsRes.data ?? []).map((trip) => {
    const missionList = extractMissionsFromTripJoin(
      trip.trip_missions as { missions: unknown }[],
    )
    const { missions, topMissions, extraMissionCount } =
      formatTourCardMissions(missionList)
    const tenant = parseTenantJoin(trip.tenants)
    const company = marketplaceCompanyFromTenant(trip.tenant_id as string, tenant)

    return {
      sourceType: 'trip' as const,
      id: trip.id,
      name: trip.title,
      description: trip.description,
      image_url: trip.image_url,
      price: trip.price != null ? Number(trip.price) : null,
      duration_days: trip.duration_days,
      location: trip.location,
      start_date: trip.created_at,
      companyName: tenant?.name ?? null,
      company,
      missions,
      topMissions,
      extraMissionCount,
    }
  })

  return tripCards
}

/** Travel companies with at least one published marketplace trip. */
export async function getMarketplaceCompaniesAction(): Promise<MarketplaceCompany[]> {
  const supabase = await createClient()

  const { data: publishedTrips, error: tripsError } = await supabase
    .from('trips')
    .select('tenant_id')
    .eq('is_published', true)

  if (tripsError) {
    console.error('⛔ getMarketplaceCompaniesAction trips:', tripsError.message)
    return []
  }

  const tenantIds = [
    ...new Set((publishedTrips ?? []).map((t) => t.tenant_id as string)),
  ]
  if (tenantIds.length === 0) return []

  const { data: tenants, error } = await supabase
    .from('tenants')
    .select('id, name, description, logo_url, contact_email, website, location')
    .in('id', tenantIds)
    .order('name')

  if (error) {
    console.error('⛔ getMarketplaceCompaniesAction tenants:', error.message)
    return []
  }

  return (tenants ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description ?? null,
    logoUrl: t.logo_url ?? null,
    location: t.location ?? null,
    website: t.website ?? null,
    contactEmail: t.contact_email ?? null,
  }))
}

// 4. Fetch single published trip template (marketplace preview)
export async function getTourDetailsAction(id: string) {
  const supabase = await createClient()

  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select(
      `
      *,
      tenants ( name, logo_url, description, location, website, contact_email ),
      trip_missions (
        missions (*)
      ),
      master_activities (
        id,
        name,
        default_sequence_order,
        day_number,
        start_time,
        description
      ),
      trip_days (
        day_number,
        title,
        location
      )
    `,
    )
    .eq('id', id)
    .eq('is_published', true)
    .maybeSingle()

  if (tripError || !trip) {
    if (tripError) {
      console.error('⛔ getTourDetailsAction trip:', tripError.message)
    }
    return null
  }

  const missionList = extractMissionsFromTripJoin(
    trip.trip_missions as { missions: unknown }[],
  )
  const { missions } = formatTourCardMissions(missionList)
  type TemplateActivity = {
    id: string
    name: string
    default_sequence_order: number
    day_number: number | null
    start_time: string | null
    description: string | null
  }
  const activities = (trip.master_activities ?? []) as TemplateActivity[]
  const days = mergeDays(
    ((trip.trip_days ?? []) as ItineraryDay[]),
    activities.map((a) => ({ day_number: a.day_number ?? 1 })),
  )

  const journey_days = days.map((d) => ({
    id: `trip-day-${d.day_number}`,
    day_number: d.day_number,
    title: d.title,
    location: d.location,
    journey_steps: activities
      .filter((a) => (a.day_number ?? 1) === d.day_number)
      .sort((a, b) =>
        (a.start_time ?? '99:99') === (b.start_time ?? '99:99')
          ? a.default_sequence_order - b.default_sequence_order
          : (a.start_time ?? '99:99').localeCompare(b.start_time ?? '99:99'),
      )
      .map((act) => ({
        id: act.id,
        title: act.name,
        time_slot: act.start_time ?? '',
        description: act.description,
      })),
  }))

  const tenant = parseTenantJoin(trip.tenants)
  const company = marketplaceCompanyFromTenant(trip.tenant_id as string, tenant)

  return {
    sourceType: 'trip' as const,
    id: trip.id,
    name: trip.title,
    description: trip.description,
    image_url: trip.image_url,
    price: trip.price != null ? Number(trip.price) : null,
    duration_days: trip.duration_days,
    location: trip.location,
    start_date: trip.created_at,
    companyName: tenant?.name ?? null,
    company,
    missions,
    journey_days,
    isTripTemplate: true,
  }
}

/** Clears legacy auth metadata so tourist re-joins with room_code. */
export async function clearLegacySessionMetadataAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const meta = user.user_metadata ?? {};
  if (!meta.session_id && meta.room_id) {
    return { success: true as const, cleared: false };
  }

  const { error } = await supabase.auth.updateUser({
    data: {
      ...meta,
      session_id: null,
      room_id: meta.room_id ?? null,
      trip_id: meta.trip_id ?? null,
    },
  });

  if (error) return { error: error.message };
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/");
  return { success: true as const, cleared: true };
}

/** Join live expedition via moderator-issued room code (SDD dashboard flow). */
export async function joinRoomByCodeAction(roomCode: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Unauthorized' }

  const trimmed = roomCode.trim()
  if (!trimmed) return { error: 'Enter your expedition code' }

  const { data, error } = await supabase.rpc('join_room_by_code', {
    p_room_code: trimmed,
  })

  if (error) {
    console.error('⛔ join_room_by_code:', error.message)
    const already = error.message.match(/ALREADY_IN_ACTIVE_EXPEDITION:(\S+)/)
    const msg = error.message.includes('Invalid room code')
      ? 'Invalid expedition code'
      : already
        ? `You're already on expedition ${already[1]}. Finish it before joining another.`
        : error.message
    return { error: msg }
  }

  const payload = data as { room_id?: string; trip_id?: string; room_code?: string } | null
  if (!payload?.room_id) {
    return { error: 'Could not join expedition' }
  }

  const { error: updateError } = await supabase.auth.updateUser({
    data: {
      room_id: payload.room_id,
      trip_id: payload.trip_id ?? null,
      session_id: null,
    },
  })

  if (updateError) {
    console.error('⛔ joinRoom metadata:', updateError.message)
    return { error: 'Joined room but failed to save profile state' }
  }

  const { revalidatePath } = await import('next/cache')
  revalidatePath('/')
  revalidatePath('/tours')

  await sendPushToUsers([user.id], {
    title: "You joined the expedition! 🏔️",
    body: "Your live agenda is ready. Watch for tips from your guide.",
    url: "/",
    tag: "room-join",
  })

  return {
    success: true as const,
    roomId: payload.room_id,
    tripId: payload.trip_id ?? null,
    roomCode: payload.room_code ?? trimmed,
  }
}

async function resolveActiveRoomId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  metadataRoomId?: string | null,
) {
  // Source of truth is room_members (RLS lets a tourist read their own rows).
  // Only ACTIVE rooms count: once a room is archived (all activities done) it
  // drops off the dashboard so the traveler can enter the next journey's code.
  // We honour the metadata room_id only when it's still an active membership,
  // otherwise stale metadata would short-circuit to an inaccessible room.
  const { data: memberships } = await supabase
    .from('room_members')
    .select('room_id, joined_at, rooms(status)')
    .eq('profile_id', userId)
    .order('joined_at', { ascending: false })

  const activeRoomIds = (memberships ?? [])
    .filter((m) => {
      const room = Array.isArray(m.rooms) ? m.rooms[0] : m.rooms
      return (room as { status?: string } | null)?.status === 'active'
    })
    .map((m) => m.room_id as string)

  if (metadataRoomId && activeRoomIds.includes(metadataRoomId)) {
    return metadataRoomId
  }

  return activeRoomIds[0] ?? null
}

/** Active expedition for dashboard — rooms + live room_activities timeline. */
export async function getTouristActiveRoomAction(
  userId: string,
  metadataRoomId?: string | null,
) {
  const supabase = await createClient()
  const roomId = await resolveActiveRoomId(supabase, userId, metadataRoomId)
  if (!roomId) return null

  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select(
      `
      id,
      room_code,
      trip_id,
      status,
      start_date,
      trips (
        title,
        location,
        image_url,
        description
      ),
      room_activities (
        id,
        name,
        sequence_order,
        status,
        day_number,
        start_time,
        description,
        status_note
      )
    `,
    )
    .eq('id', roomId)
    .maybeSingle()

  if (roomError || !room) {
    console.error('⛔ getTouristActiveRoomAction:', roomError?.message)
    return null
  }

  const tripRaw = room.trips as unknown
  const trip = (Array.isArray(tripRaw) ? tripRaw[0] : tripRaw) as {
    title: string
    location?: string | null
    image_url?: string | null
  } | null

  const activities = (room.room_activities ?? []) as Parameters<
    typeof mapRoomToActiveExpedition
  >[0]['activities']

  const { data: days } = await supabase
    .from('trip_days')
    .select('day_number, title, location')
    .eq('trip_id', room.trip_id)
    .order('day_number')

  return mapRoomToActiveExpedition({
    room: {
      id: room.id,
      room_code: room.room_code,
      trip_id: room.trip_id,
      start_date: (room.start_date as string | null) ?? null,
    },
    trip,
    days: (days ?? []) as ItineraryDay[],
    activities,
  })
}

/** Tourist marks an in-progress agenda stop complete (guide must start it first). */
export async function completeRoomActivityAction(
  userId: string,
  activityId: string,
) {
  const supabase = await createClient()
  if (!(await isSessionUser(supabase, userId))) {
    return { success: false as const, error: 'Unauthorized' }
  }

  const { data, error } = await supabase.rpc('tourist_complete_room_activity', {
    p_activity_id: activityId,
  })

  if (error) {
    return { success: false as const, error: error.message }
  }

  const payload = data as { xp_reward?: number } | null
  const xp = Number(payload?.xp_reward ?? 25)

  return applyRewards(supabase, userId, xp, 0)
}

/** @deprecated Use completeRoomActivityAction — kept for API routes still on journey_steps. */
export async function completeJourneyStepAction(userId: string, stepId: string) {
  return completeRoomActivityAction(userId, stepId)
}

export async function claimDailyCheckinAction(userId: string) {
  const supabase = await createClient()
  if (!(await isSessionUser(supabase, userId))) {
    return { success: false as const, error: 'Unauthorized' }
  }
  return claimDailyCheckinForUser(userId)
}

export async function getUserProgressAction(userId: string) {
  const supabase = await createClient();
  const { data: user, error } = await supabase
    .from('users')
    .select('total_xp, current_xp, available_points, level, xp_threshold, completed_quests')
    .eq('id', userId)
    .single();

  if (error || !user) return null;

  return {
    totalXp: Number(user.total_xp || 0),
    currentXp: Number(user.current_xp || 0),
    pointsBalance: Number(user.available_points || 0),
    level: Number(user.level || 1),
    xpThreshold: Number(user.xp_threshold || 1000),
    completedQuests: Number(user.completed_quests || 0),
  };
}

/** Room leaderboard + expedition recap. Access is checked inside the RPC (members, guide, staff). */
export async function getRoomRecapAction(roomId: string): Promise<RoomRecap | null> {
  if (!roomId) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_room_recap', { p_room_id: roomId })
  if (error) {
    console.error('⛔ getRoomRecapAction:', error.message)
    return null
  }
  return (data as RoomRecap | null) ?? null
}

/**
 * Most recent expedition the user finished (room archived) within the last 30 days,
 * so the dashboard can offer its recap after the live itinerary disappears.
 */
export async function getLatestFinishedRoomAction(): Promise<{
  roomId: string
  title: string
} | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: memberships, error } = await supabase
    .from('room_members')
    .select('room_id, joined_at, rooms(status, updated_at, trips(title))')
    .eq('profile_id', user.id)
    .order('joined_at', { ascending: false })
    .limit(10)

  if (error || !memberships) return null

  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
  for (const m of memberships) {
    const room = (Array.isArray(m.rooms) ? m.rooms[0] : m.rooms) as {
      status?: string
      updated_at?: string
      trips?: { title?: string } | { title?: string }[] | null
    } | null
    if (room?.status !== 'archived') continue
    if (room.updated_at && new Date(room.updated_at).getTime() < cutoff) continue
    const trip = Array.isArray(room.trips) ? room.trips[0] : room.trips
    return { roomId: m.room_id as string, title: trip?.title ?? 'Your expedition' }
  }
  return null
}
