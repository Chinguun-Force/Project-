-- Remove the legacy "sessions" era schema.
-- Replaced by trips -> rooms -> room_members (+ trip_days / master_activities / room_activities).

-- 1. Legacy XP triggers and functions (only used these tables)
drop trigger if exists trg_step_complete_xp on public.journey_steps;
drop trigger if exists trg_journey_step_complete_xp on public.journey_steps;
drop function if exists public.handle_xp_on_step_complete();
drop function if exists public.award_xp_to_session_users();
drop function if exists public.award_xp_to_participants();

-- 2. Links from live tables to sessions
-- quests.session_id stays (code still filters on it); only the FK goes.
alter table public.quests drop constraint if exists quests_session_id_fkey;
-- users.session_id is not read anywhere.
alter table public.users drop constraint if exists users_session_id_fkey;
alter table public.users drop column if exists session_id;

-- 3. Legacy tables (children first, no CASCADE)
drop table if exists public.timeline_items;
drop table if exists public.journey_steps;
drop table if exists public.journey_days;
drop table if exists public.session_missions;
drop table if exists public.session_participants;
drop table if exists public.sessions;
