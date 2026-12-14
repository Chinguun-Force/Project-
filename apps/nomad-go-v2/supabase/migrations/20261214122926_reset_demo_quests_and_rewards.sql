-- Owner request (14 Dec 2026): quests were demo data.
-- Applied to the live DB via Supabase MCP as migration 20261214122926 "reset_demo_quests_and_rewards".
-- 1) Keep a copy in the private `backup` schema (not exposed through the API).
-- 2) Delete every quest and everything tied to it.
-- 3) Reset every user's XP, level and Shagai to the starting values.
-- Missions, mission completions and trips are not touched.
create schema if not exists backup;
revoke all on schema backup from anon, authenticated;

create table backup.quests_20261214            as select * from public.quests;
create table backup.quest_data_20261214        as select * from public.quest_data;
create table backup.quest_answers_20261214     as select * from public.quest_answers;
create table backup.user_quests_20261214       as select * from public.user_quests;
create table backup.quest_submissions_20261214 as select * from public.quest_submissions;
create table backup.users_rewards_20261214     as
  select id, level, total_xp, current_xp, xp_threshold, available_points, completed_quests
  from public.users;

-- Cascades to quest_data, quest_answers, user_quests, quest_submissions,
-- quest_responses and feedbacks.
delete from public.quests;

update public.users
set level = 1,
    total_xp = 0,
    current_xp = 0,
    xp_threshold = 1000,
    available_points = 0,
    completed_quests = 0;
