/** Shape returned by the `admin_dashboard` RPC (migration 20261216100000_admin_dashboard.sql). */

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
  }
  /**
   * Billable seats: one tourist in one group (room), by join month (UB time).
   * Staff are excluded; one person on two trips = two seats.
   */
  travelers: {
    total: number
    this_month: number
    last_month: number
    people: number
    groups_total: number
    monthly: { month: string; travelers: number }[]
  }
  companies: AdminDashboardCompany[]
  recent: AdminDashboardEvent[]
  top_users: { name: string; role: string; xp: number | null; level: number | null; points: number | null }[]
  feedbacks: { at: string; user: string | null; rating: number | null; text: string | null }[]
}

export type AdminDashboardCompany = {
  id: string
  name: string
  travelers_total: number
  travelers_this_month: number
  travelers_last_month: number
  groups_total: number
  groups_active: number
  groups_finished: number
  trips: number
  trips_published: number
  guides: number
  moderators: number
  last_join_at: string | null
  top_trip: { title: string; travelers: number } | null
}
