-- APPLY ONLY AFTER the code that writes rewards with the service role
-- (src/lib/rewards/grantRewards.ts) is deployed to production.
-- Before that, production still writes XP/points with the user's own session and would break.
--
-- Signed-in users may only write their own name/email/avatar (and the legacy, non-authoritative
-- users.role used by AuthContext.syncUserProfile). XP, points, level and check-in date are
-- server-only (service role).
revoke insert, update, delete, truncate, references, trigger on public.users from authenticated;
grant insert (id, full_name, email, role, avatar_url) on public.users to authenticated;
grant update (full_name, email, role, avatar_url) on public.users to authenticated;
