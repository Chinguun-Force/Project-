/** Shape returned by the `get_room_recap` RPC (migration 20261216080000_room_recap.sql). */

export type RoomLeaderboardEntry = {
  profile_id: string
  name: string
  avatar_url: string | null
  xp: number
  missions: number
  quests: number
  rank: number
  is_me: boolean
}

export type RoomRecap = {
  room: {
    id: string
    code: string
    status: 'active' | 'archived'
    title: string
    location: string | null
    image_url: string | null
    start_date: string | null
    ended_at: string | null
    duration_days: number | null
  }
  activities: { total: number; completed: number; skipped: number; days: number }
  leaderboard: RoomLeaderboardEntry[]
  my_missions: {
    id: string
    title: string
    image_url: string | null
    xp: number
    completed_at: string
  }[]
}

/** First name only — keeps rows short on a phone. */
export function shortName(name: string): string {
  const first = name.trim().split(/\s+/)[0]
  return first || 'Explorer'
}

export function recapSeenKey(userId: string, roomId: string) {
  return `recap-seen:${userId}:${roomId}`
}

/** Top `limit` rows; if the viewer is lower down, their own row is returned separately. */
export function visibleRows(entries: RoomLeaderboardEntry[], limit: number) {
  const top = entries.slice(0, limit)
  const me = entries.find((e) => e.is_me)
  return { top, me: me && !top.includes(me) ? me : null }
}
