/** Shape returned by the `admin_dashboard` RPC (migration 20261216100000_admin_dashboard.sql). */

export type AdminDashboardRoom = {
  id: string
  code: string
  status: 'active' | 'archived'
  start_date: string | null
  trip: string
  company: string | null
  guide: string | null
  members: number
  activities_total: number
  activities_done: number
  activities_skipped: number
  current: string | null
  /** Trip day number (1 = start date); negative before the trip starts. Null when archived. */
  day: number | null
  last_update: string | null
}

export type AdminDashboardEvent = {
  kind: 'signup' | 'mission' | 'quest' | 'join'
  at: string
  user: string
  detail: string | null
  xp?: number
}

export type AdminDashboard = {
  generated_at: string
  users: {
    total: number
    by_role: Record<string, number>
    signups_7d: number
    active_24h: number
    active_7d: number
    push_subscribers: number
    unconfirmed: number
  }
  content: {
    companies: number
    trips: number
    trips_published: number
    missions: number
    missions_no_image: number
    missions_no_pin: number
    missions_no_content: number
    quests: number
    quests_active: number
  }
  engagement: {
    missions_total: number
    missions_7d: number
    missions_today: number
    quests_total: number
    quests_7d: number
    xp_7d: number
    feedbacks: number
    series: { day: string; missions: number; quests: number; signups: number }[]
  }
  rooms: {
    active: number
    archived: number
    travelers_on_trip: number
    list: AdminDashboardRoom[]
  }
  companies: {
    id: string
    name: string
    moderators: number
    guides: number
    trips: number
    trips_published: number
    active_rooms: number
    travelers: number
  }[]
  recent: AdminDashboardEvent[]
  top_users: { name: string; role: string; xp: number | null; level: number | null; points: number | null }[]
  feedbacks: { at: string; user: string | null; rating: number | null; text: string | null }[]
}
