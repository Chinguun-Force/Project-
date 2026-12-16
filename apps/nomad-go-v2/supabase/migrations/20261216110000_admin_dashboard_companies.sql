-- Admin dashboard v2: per-company "travelers received" replaces the live room list
-- (live trip progress belongs to the company/moderator panel, not the platform admin).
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
      'total', (select count(distinct rm.profile_id) from room_members rm),
      'last_30d', (select count(distinct rm.profile_id) from room_members rm where rm.joined_at >= now() - interval '30 days'),
      'groups_total', (select count(*) from rooms),
      'monthly', (
        select jsonb_agg(jsonb_build_object(
                 'month', to_char(m.m, 'YYYY-MM'),
                 'travelers', (select count(distinct rm.profile_id) from room_members rm
                                where date_trunc('month', rm.joined_at at time zone v_tz) = m.m)
               ) order by m.m)
          from generate_series(date_trunc('month', now() at time zone v_tz) - interval '5 months',
                               date_trunc('month', now() at time zone v_tz), interval '1 month') as m(m)
      )
    ),

    'companies', coalesce((
      select jsonb_agg(c order by (c->>'travelers_total')::int desc, c->>'name')
        from (
          select jsonb_build_object(
                   'id', tn.id,
                   'name', tn.name,
                   'travelers_total', (select count(distinct rm.profile_id) from room_members rm join rooms r on r.id = rm.room_id where r.tenant_id = tn.id),
                   'travelers_30d', (select count(distinct rm.profile_id) from room_members rm join rooms r on r.id = rm.room_id
                                      where r.tenant_id = tn.id and rm.joined_at >= now() - interval '30 days'),
                   'groups_total', (select count(*) from rooms r where r.tenant_id = tn.id),
                   'groups_active', (select count(*) from rooms r where r.tenant_id = tn.id and r.status = 'active'),
                   'groups_finished', (select count(*) from rooms r where r.tenant_id = tn.id and r.status = 'archived'),
                   'trips', (select count(*) from trips t where t.tenant_id = tn.id),
                   'trips_published', (select count(*) from trips t where t.tenant_id = tn.id and t.is_published),
                   'guides', (select count(*) from profiles p where p.tenant_id = tn.id and p.role = 'guide'),
                   'moderators', (select count(*) from profiles p where p.tenant_id = tn.id and p.role = 'moderator'),
                   'last_join_at', (select max(rm.joined_at) from room_members rm join rooms r on r.id = rm.room_id where r.tenant_id = tn.id),
                   'top_trip', (select jsonb_build_object('title', t.title, 'travelers', count(distinct rm.profile_id))
                                  from trips t
                                  join rooms r on r.trip_id = t.id
                                  join room_members rm on rm.room_id = r.id
                                 where t.tenant_id = tn.id
                                 group by t.id, t.title
                                 order by count(distinct rm.profile_id) desc, t.title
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
  'Admin monitoring dashboard (users, content health, engagement, travelers received per company, recent activity). Platform admins only.';
