-- Room leaderboard + expedition recap.
--
-- There is no per-room XP ledger: rewards go straight onto `users`. A member's
-- score for a room is therefore what they earned while in it — missions and
-- quests completed between joining the room and the room ending (archived) —
-- read from user_missions / user_quests, which only the owner can read via RLS.
-- This SECURITY DEFINER function exposes only aggregates, and only to people in
-- the room (members, its guide, company moderators, admins).

create or replace function public.get_room_recap(p_room_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_room record;
  v_end timestamptz;
  v_quest_xp constant int := 3; -- DEFAULT_QUEST_XP_REWARD in src/lib/gamification.ts
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  select r.id, r.room_code, r.status, r.start_date, r.guide_id, r.tenant_id, r.updated_at,
         t.title, t.location, t.image_url, t.duration_days
    into v_room
    from rooms r
    join trips t on t.id = r.trip_id
   where r.id = p_room_id;

  if not found then
    raise exception 'Room not found';
  end if;

  if not (
    is_room_member(p_room_id)
    or v_room.guide_id = v_uid
    or is_admin()
    or (is_company_moderator() and v_room.tenant_id = current_profile_tenant_id())
  ) then
    raise exception 'Unauthorized';
  end if;

  -- A finished room stops counting at the moment its last activity was closed.
  if v_room.status = 'archived' then
    select greatest(v_room.updated_at, max(ra.updated_at))
      into v_end
      from room_activities ra
     where ra.room_id = p_room_id;
  else
    v_end := now();
  end if;

  with members as (
    select rm.profile_id, rm.joined_at,
           coalesce(nullif(trim(u.full_name), ''), nullif(trim(p.full_name), ''), 'Explorer') as name,
           u.avatar_url
      from room_members rm
      left join users u on u.id = rm.profile_id
      left join profiles p on p.id = rm.profile_id
     where rm.room_id = p_room_id
  ),
  mission_stats as (
    select m.profile_id,
           count(um.id)::int as missions,
           coalesce(sum(um.xp_awarded), 0)::int as mission_xp
      from members m
      join user_missions um
        on um.user_id = m.profile_id
       and um.completed_at >= m.joined_at
       and um.completed_at <= v_end
     group by m.profile_id
  ),
  quest_stats as (
    select m.profile_id, count(uq.id)::int as quests
      from members m
      join user_quests uq
        on uq.user_id = m.profile_id
       and uq.status = 'completed'
       and coalesce(uq.completed_at, uq.created_at) >= m.joined_at
       and coalesce(uq.completed_at, uq.created_at) <= v_end
     group by m.profile_id
  ),
  board as (
    select m.profile_id, m.name, m.avatar_url,
           coalesce(ms.missions, 0) as missions,
           coalesce(qs.quests, 0) as quests,
           coalesce(ms.mission_xp, 0) + coalesce(qs.quests, 0) * v_quest_xp as xp,
           m.joined_at
      from members m
      left join mission_stats ms on ms.profile_id = m.profile_id
      left join quest_stats qs on qs.profile_id = m.profile_id
  ),
  ranked as (
    select b.*,
           rank() over (order by b.xp desc, b.missions desc) as rank
      from board b
  )
  select jsonb_build_object(
    'room', jsonb_build_object(
      'id', v_room.id,
      'code', v_room.room_code,
      'status', v_room.status,
      'title', v_room.title,
      'location', v_room.location,
      'image_url', v_room.image_url,
      'start_date', v_room.start_date,
      'ended_at', case when v_room.status = 'archived' then v_end end,
      'duration_days', v_room.duration_days
    ),
    'activities', (
      select jsonb_build_object(
        'total', count(*),
        'completed', count(*) filter (where ra.status = 'completed'),
        'skipped', count(*) filter (where ra.status = 'skipped'),
        'days', count(distinct ra.day_number)
      )
      from room_activities ra
      where ra.room_id = p_room_id
    ),
    'leaderboard', coalesce((
      select jsonb_agg(jsonb_build_object(
               'profile_id', r.profile_id,
               'name', r.name,
               'avatar_url', r.avatar_url,
               'xp', r.xp,
               'missions', r.missions,
               'quests', r.quests,
               'rank', r.rank,
               'is_me', r.profile_id = v_uid
             ) order by r.rank, r.joined_at)
        from ranked r
    ), '[]'::jsonb),
    'my_missions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', mi.id,
               'title', mi.title,
               'image_url', mi.image_url,
               'xp', um.xp_awarded,
               'completed_at', um.completed_at
             ) order by um.completed_at)
        from room_members rm
        join user_missions um
          on um.user_id = rm.profile_id
         and um.completed_at >= rm.joined_at
         and um.completed_at <= v_end
        join missions mi on mi.id = um.mission_id
       where rm.room_id = p_room_id
         and rm.profile_id = v_uid
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_room_recap(uuid) from public, anon;
grant execute on function public.get_room_recap(uuid) to authenticated;

comment on function public.get_room_recap(uuid) is
  'Room leaderboard + expedition recap. Scores = mission XP + quest XP earned between joining and the room ending. Members, guide, company moderators and admins only.';
