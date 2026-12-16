-- Billing-ready traveler counts + one active expedition per person.
--
-- Nomad-Go plans to charge companies a fee per traveler. The billable unit is a SEAT:
-- one tourist in one group (room). A person who travels twice with a company is two
-- seats; staff (guides, moderators, admins) who join a room for testing are not counted.
-- Seats are attributed to the month the traveler joined (Asia/Ulaanbaatar).
--
-- 1) enforce_single_active_room: a person can't be in two ACTIVE rooms at once.
-- 2) admin_dashboard v3: seat counts (total / this month / last month) per company.
-- SECURITY DEFINER so it can read across tenants and auth.users (last sign-in);
-- callable only by platform admins (is_admin()).

create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_tz constant text := 'Asia/Ulaanbaatar';
  v_today date := (now() at time zone v_tz)::date;
  v_month timestamp := date_trunc('month', now() at time zone v_tz);
  v_result jsonb;
begin
  if auth.uid() is null or not is_admin() then
    raise exception 'Unauthorized';
  end if;

  with
  names as (
    select p.id,
           coalesce(nullif(trim(u.full_name), ''), nullif(trim(p.full_name), ''), split_part(au.email, '@', 1), 'User') as name,
           p.role::text as role
      from profiles p
      left join users u on u.id = p.id
      left join auth.users au on au.id = p.id
  ),
  days as (
    select generate_series(v_today - 13, v_today, interval '1 day')::date as d
  ),
  -- Billable seats: one tourist in one room, attributed to the join month.
  seats as (
    select rm.room_id, rm.profile_id, rm.joined_at, r.tenant_id, r.trip_id,
           date_trunc('month', rm.joined_at at time zone v_tz) as month
      from room_members rm
      join rooms r on r.id = rm.room_id
      join profiles p on p.id = rm.profile_id
     where p.role = 'tourist'
  )
  select jsonb_build_object(
    'generated_at', now(),

    'users', jsonb_build_object(
      'total', (select count(*) from profiles),
      'by_role', (select coalesce(jsonb_object_agg(role, n), '{}'::jsonb)
                    from (select role::text, count(*) n from profiles group by role) r),
      'signups_7d', (select count(*) from profiles where created_at >= now() - interval '7 days'),
      'active_24h', (select count(*) from auth.users where last_sign_in_at >= now() - interval '24 hours'),
      'active_7d', (select count(*) from auth.users where last_sign_in_at >= now() - interval '7 days'),
      'push_subscribers', (select count(distinct user_id) from push_subscriptions),
      'unconfirmed', (select count(*) from auth.users where email_confirmed_at is null)
    ),

    'content', jsonb_build_object(
      'companies', (select count(*) from tenants),
      'trips', (select count(*) from trips),
      'trips_published', (select count(*) from trips where is_published),
      'missions', (select count(*) from missions),
      'missions_no_image', (select count(*) from missions where coalesce(image_url, '') = ''),
      'missions_no_pin', (select count(*) from missions where latitude is null or longitude is null),
      'missions_no_content', (select count(*) from missions where coalesce(history, '') = ''),
      'quests', (select count(*) from quests),
      'quests_active', (select count(*) from quests where session_id is null and coalesce(status, 'active') <> 'archived')
    ),

    'engagement', jsonb_build_object(
      'missions_total', (select count(*) from user_missions),
      'missions_7d', (select count(*) from user_missions where completed_at >= now() - interval '7 days'),
      'missions_today', (select count(*) from user_missions where (completed_at at time zone v_tz)::date = v_today),
      'quests_total', (select count(*) from user_quests where status = 'completed'),
      'quests_7d', (select count(*) from user_quests where status = 'completed' and coalesce(completed_at, created_at) >= now() - interval '7 days'),
      'xp_7d', (select coalesce(sum(xp_awarded), 0) from user_missions where completed_at >= now() - interval '7 days'),
      'feedbacks', (select count(*) from feedbacks),
      'series', (
        select jsonb_agg(jsonb_build_object(
                 'day', d.d,
                 'missions', (select count(*) from user_missions um where (um.completed_at at time zone v_tz)::date = d.d),
                 'quests', (select count(*) from user_quests uq where uq.status = 'completed'
                              and (coalesce(uq.completed_at, uq.created_at) at time zone v_tz)::date = d.d),
                 'signups', (select count(*) from profiles p where (p.created_at at time zone v_tz)::date = d.d)
               ) order by d.d)
          from days d
      )
    ),

    'rooms', jsonb_build_object(
      'active', (select count(*) from rooms where status = 'active'),
      'archived', (select count(*) from rooms where status = 'archived'),
      'travelers_on_trip', (select count(distinct rm.profile_id) from room_members rm join rooms r on r.id = rm.room_id where r.status = 'active')
    ),

    'travelers', jsonb_build_object(
      'total', (select count(*) from seats),
      'this_month', (select count(*) from seats where month = v_month),
      'last_month', (select count(*) from seats where month = v_month - interval '1 month'),
      'people', (select count(distinct profile_id) from seats),
      'groups_total', (select count(*) from rooms),
      'monthly', (
        select jsonb_agg(jsonb_build_object(
                 'month', to_char(m.m, 'YYYY-MM'),
                 'travelers', (select count(*) from seats where seats.month = m.m)
               ) order by m.m)
          from generate_series(v_month - interval '5 months', v_month, interval '1 month') as m(m)
      )
    ),

    'companies', coalesce((
      select jsonb_agg(c order by (c->>'travelers_total')::int desc, c->>'name')
        from (
          select jsonb_build_object(
                   'id', tn.id,
                   'name', tn.name,
                   'travelers_total', (select count(*) from seats where seats.tenant_id = tn.id),
                   'travelers_this_month', (select count(*) from seats where seats.tenant_id = tn.id and seats.month = v_month),
                   'travelers_last_month', (select count(*) from seats where seats.tenant_id = tn.id
                                             and seats.month = v_month - interval '1 month'),
                   'groups_total', (select count(*) from rooms r where r.tenant_id = tn.id),
                   'groups_active', (select count(*) from rooms r where r.tenant_id = tn.id and r.status = 'active'),
                   'groups_finished', (select count(*) from rooms r where r.tenant_id = tn.id and r.status = 'archived'),
                   'trips', (select count(*) from trips t where t.tenant_id = tn.id),
                   'trips_published', (select count(*) from trips t where t.tenant_id = tn.id and t.is_published),
                   'guides', (select count(*) from profiles p where p.tenant_id = tn.id and p.role = 'guide'),
                   'moderators', (select count(*) from profiles p where p.tenant_id = tn.id and p.role = 'moderator'),
                   'last_join_at', (select max(joined_at) from seats where seats.tenant_id = tn.id),
                   'top_trip', (select jsonb_build_object('title', t.title, 'travelers', count(*))
                                  from seats
                                  join trips t on t.id = seats.trip_id
                                 where seats.tenant_id = tn.id
                                 group by t.id, t.title
                                 order by count(*) desc, t.title
                                 limit 1)
                 ) as c
            from tenants tn
        ) s
    ), '[]'::jsonb),

    'recent', coalesce((
      select jsonb_agg(e order by (e->>'at')::timestamptz desc)
        from (
          select * from (
            select jsonb_build_object('kind', 'signup', 'at', p.created_at, 'user', n.name, 'detail', n.role) e
              from profiles p join names n on n.id = p.id
             order by p.created_at desc limit 10
          ) a
          union all
          select * from (
            select jsonb_build_object('kind', 'mission', 'at', um.completed_at, 'user', n.name,
                                      'detail', m.title, 'xp', um.xp_awarded) e
              from user_missions um
              join names n on n.id = um.user_id
              join missions m on m.id = um.mission_id
             order by um.completed_at desc limit 15
          ) b
          union all
          select * from (
            select jsonb_build_object('kind', 'quest', 'at', coalesce(uq.completed_at, uq.created_at), 'user', n.name,
                                      'detail', q.title) e
              from user_quests uq
              join names n on n.id = uq.user_id
              join quests q on q.id = uq.quest_id
             where uq.status = 'completed'
             order by coalesce(uq.completed_at, uq.created_at) desc limit 15
          ) c
          union all
          select * from (
            select jsonb_build_object('kind', 'join', 'at', rm.joined_at, 'user', n.name,
                                      'detail', r.room_code || ' · ' || t.title) e
              from room_members rm
              join names n on n.id = rm.profile_id
              join rooms r on r.id = rm.room_id
              join trips t on t.id = r.trip_id
             order by rm.joined_at desc limit 10
          ) d
        ) ev
       where (e->>'at') is not null
    ), '[]'::jsonb),

    'top_users', coalesce((
      select jsonb_agg(jsonb_build_object('name', n.name, 'role', n.role, 'xp', u.total_xp,
                                          'level', u.level, 'points', u.available_points)
                       order by u.total_xp desc nulls last)
        from (select * from users order by total_xp desc nulls last limit 5) u
        join names n on n.id = u.id
    ), '[]'::jsonb),

    'feedbacks', coalesce((
      select jsonb_agg(jsonb_build_object('at', f.created_at, 'user', n.name, 'rating', f.rating,
                                          'text', f.feedback_text) order by f.created_at desc)
        from (select * from feedbacks order by created_at desc limit 5) f
        left join names n on n.id = f.user_id
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated;

comment on function public.admin_dashboard() is
  'Admin monitoring dashboard (users, content health, engagement, billable traveler seats per company, recent activity). Platform admins only.';


-- ── One active expedition per person ─────────────────────────────────────────
-- Fires on every insert path (join_room_by_code, moderator adding members), before
-- the unique (room_id, profile_id) check, so re-joining the same room still works.
create or replace function public.enforce_single_active_room()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_other text;
begin
  select r.room_code into v_other
    from room_members rm
    join rooms r on r.id = rm.room_id
   where rm.profile_id = new.profile_id
     and rm.room_id <> new.room_id
     and r.status = 'active'
   limit 1;

  if v_other is not null
     and exists (select 1 from rooms r where r.id = new.room_id and r.status = 'active') then
    raise exception 'ALREADY_IN_ACTIVE_EXPEDITION:%', v_other
      using hint = 'Finish or leave the current expedition before joining another.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_single_active_room() from public, anon, authenticated;

create or replace trigger room_members_single_active_room
  before insert on public.room_members
  for each row execute function public.enforce_single_active_room();
