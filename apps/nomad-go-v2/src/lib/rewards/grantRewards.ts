/**
 * Server-side reward logic.
 *
 * SECURITY: this module must NOT have a "use server" directive. Anything exported
 * from a "use server" file becomes a public POST endpoint that any browser can call
 * with any arguments (e.g. +999999 XP). Import these helpers only from server
 * actions or API routes that have already identified the user from the session.
 */
import { createClient as createServiceClient, type SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_QUEST_XP_REWARD } from '@/lib/gamification'
import { getSupabaseConfig } from '@/utils/supabase/config'

/**
 * XP, points and level columns on `users` are not writable by signed-in users
 * (see migration lock_users_reward_columns), so rewards are written with the service role.
 */
function getRewardsClient(): SupabaseClient {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY')
  const { url } = getSupabaseConfig()
  return createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type RewardResult =
  | {
      success: true
      finalXpReward: number
      finalPointReward: number
      newLevel: number
      hasLeveledUp: boolean
    }
  | { success: false; error: string }

/** Adds XP/points to a user and handles level-ups. `userId` must come from the session. */
export async function applyRewards(
  _sessionClient: SupabaseClient,
  userId: string,
  baseXp: number,
  basePoints: number,
): Promise<RewardResult> {
  const supabase = getRewardsClient()
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('total_xp, current_xp, available_points, level, xp_threshold')
    .eq('id', userId)
    .single()

  if (userError || !user) {
    return { success: false, error: 'User not found' }
  }

  const currentLevel = user.level || 1
  const currentTotalXp = Number(user.total_xp || 0)
  const currentRelativeXp = Number(user.current_xp || 0)
  const currentPoints = user.available_points || 0
  const currentThreshold = user.xp_threshold || 1000

  // Level multiplier (only for points)
  const finalPointReward = Math.floor(basePoints * (1 + currentLevel * 0.05))
  const finalXpReward = baseXp // No level-based scaling for experience points

  const newTotalXp = currentTotalXp + finalXpReward
  let newCurrentXp = currentRelativeXp + finalXpReward
  let newLevel = currentLevel
  let newThreshold = currentThreshold

  while (newCurrentXp >= newThreshold) {
    newCurrentXp = newCurrentXp - newThreshold
    newLevel += 1
    newThreshold = newThreshold + 500
  }

  const newPoints = currentPoints + finalPointReward
  const hasLeveledUp = newLevel > currentLevel

  const { error: updateError } = await supabase
    .from('users')
    .update({
      total_xp: newTotalXp,
      current_xp: newCurrentXp,
      available_points: newPoints,
      level: newLevel,
      xp_threshold: newThreshold,
    })
    .eq('id', userId)

  if (updateError) {
    return { success: false, error: updateError.message }
  }

  return { success: true, finalXpReward, finalPointReward, newLevel, hasLeveledUp }
}

/**
 * Records a quest completion and grants its reward. Callers must validate the
 * submission first and pass the session user's id.
 */
export async function completeQuestForUser(
  supabase: SupabaseClient,
  userId: string,
  questId: string,
): Promise<RewardResult> {
  const { data: quest, error: questError } = await supabase
    .from('quests')
    .select('id, point_reward')
    .eq('id', questId)
    .single()

  if (questError) {
    console.error('⛔ completeQuestForUser:', questError.message)
    return { success: false, error: questError.message }
  }
  if (!quest) {
    return { success: false, error: 'Quest not found' }
  }

  const baseXp = DEFAULT_QUEST_XP_REWARD
  const basePoints = quest.point_reward ?? 0

  const { data: existingCompletion } = await supabase
    .from('user_quests')
    .select('id')
    .eq('user_id', userId)
    .eq('quest_id', questId)
    .maybeSingle()

  if (existingCompletion) {
    return { success: false, error: 'Quest already completed' }
  }

  const { error: insertError } = await supabase.from('user_quests').insert({
    user_id: userId,
    quest_id: questId,
    status: 'completed',
  })

  if (insertError) {
    return { success: false, error: 'Failed to record completion' }
  }

  return applyRewards(supabase, userId, baseXp, basePoints)
}

/** Calendar day in Mongolia (UTC+8), e.g. "2027-01-05". */
function todayInUlaanbaatar(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' }).format(new Date())
}

/**
 * Road Blessing: +10 XP / +5 points, at most once per calendar day (UB time).
 * The claim is recorded atomically before the reward, so parallel calls can't double-claim.
 */
export async function claimDailyCheckinForUser(userId: string): Promise<RewardResult> {
  const service = getRewardsClient()
  const today = todayInUlaanbaatar()

  const { data: claimed, error } = await service
    .from('users')
    .update({ last_daily_checkin: today })
    .eq('id', userId)
    .or(`last_daily_checkin.is.null,last_daily_checkin.lt.${today}`)
    .select('id')

  if (error) return { success: false, error: error.message }
  if (!claimed?.length) return { success: false, error: 'Already claimed today' }

  return applyRewards(service, userId, 10, 5)
}
