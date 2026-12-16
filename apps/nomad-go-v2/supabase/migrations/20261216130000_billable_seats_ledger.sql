-- Append-only billing ledger for traveler seats.
--
-- Problem: seats were counted from room_members, but company moderators may delete
-- room_members and whole rooms (RLS policies room_members_moderator_manage /
-- rooms_moderator_manage are ALL), which would erase billable seats.
--
-- Fix: every tourist join writes one row to billable_seats (AFTER INSERT trigger on
-- room_members). The ledger has no foreign keys (so cascades can't remove it), no
-- client grants and no update/delete path except the void rule below. Seats are
-- counted from the ledger, not from room_members.
--
-- Void rule (joined the wrong group by mistake): when a membership is deleted, its
-- seat is voided only if ALL hold:
--   * the person joined less than 24 h ago,
--   * the trip had not started at join time (start_date null or in the future, UB time),
--   * the person completed no missions or quests since joining.
-- Otherwise the seat stays billable even though the membership is gone.

create table if not exists public.billable_seats (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  profile_id uuid not null,
  tenant_id uuid,
  trip_id uuid,
  room_code text,
  trip_title text,
  start_date date,
  joined_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now()
);

comment on table public.billable_seats is
  'Append-only billing ledger: one row per tourist joining a room. No FKs on purpose (survives room/member deletes). Written only by triggers on room_members.';

create unique index if not exists billable_seats_one_live_seat
  on public.billable_seats (room_id, profile_id) where voided_at is null;
create index if not exists billable_seats_tenant_joined on public.billable_seats (tenant_id, joined_at);

alter table public.billable_seats enable row level security;
revoke all on public.billable_seats from public, anon, authenticated;
grant select on public.billable_seats to authenticated;

create policy billable_seats_admin_select on public.billable_seats
  for select to authenticated using (is_admin());

-- ── Record a seat on every tourist join ─────────────────────────────────────
create or replace function public.record_billable_seat()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if exists (select 1 from profiles p where p.id = new.profile_id and p.role = 'tourist') then
    insert into billable_seats (room_id, profile_id, tenant_id, trip_id, room_code, trip_title, start_date, joined_at)
    select r.id, new.profile_id, r.tenant_id, r.trip_id, r.room_code, t.title, r.start_date, new.joined_at
      from rooms r
      left join trips t on t.id = r.trip_id
     where r.id = new.room_id
    on conflict (room_id, profile_id) where voided_at is null do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.record_billable_seat() from public, anon, authenticated;

create or replace trigger room_members_record_billable_seat
  after insert on public.room_members
  for each row execute function public.record_billable_seat();

-- ── Void a seat only for a genuine mistake ──────────────────────────────────
create or replace function public.void_billable_seat_on_leave()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_today date := (now() at time zone 'Asia/Ulaanbaatar')::date;
begin
  update billable_seats s
     set voided_at = now(),
         void_reason = 'removed within 24 h, trip not started, no activity'
   where s.room_id = old.room_id
     and s.profile_id = old.profile_id
     and s.voided_at is null
     and s.joined_at > now() - interval '24 hours'
     and (s.start_date is null or s.start_date > v_today)
     and not exists (select 1 from user_missions um
                      where um.user_id = old.profile_id and um.completed_at >= s.joined_at)
     and not exists (select 1 from user_quests uq
                      where uq.user_id = old.profile_id and uq.status = 'completed'
                        and coalesce(uq.completed_at, uq.created_at) >= s.joined_at);
  return old;
end;
$$;

revoke all on function public.void_billable_seat_on_leave() from public, anon, authenticated;

create or replace trigger room_members_void_billable_seat
  after delete on public.room_members
  for each row execute function public.void_billable_seat_on_leave();

-- ── Backfill existing tourist memberships ───────────────────────────────────
insert into public.billable_seats (room_id, profile_id, tenant_id, trip_id, room_code, trip_title, start_date, joined_at)
select rm.room_id, rm.profile_id, r.tenant_id, r.trip_id, r.room_code, t.title, r.start_date, rm.joined_at
  from public.room_members rm
  join public.rooms r on r.id = rm.room_id
  left join public.trips t on t.id = r.trip_id
  join public.profiles p on p.id = rm.profile_id
 where p.role = 'tourist'
on conflict (room_id, profile_id) where voided_at is null do nothing;

-- ── admin_dashboard v4: count seats from the ledger ─────────────────────────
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
  -- Billable seats come from the append-only ledger (not room_members).
  seats as (
    select s.room_id, s.profile_id, s.joined_at, s.tenant_id, s.trip_id,
           date_trunc('month', s.joined_at at time zone v_tz) as month
      from billable_seats s
     where s.voided_at is null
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
                   'top_trip', (select jsonb_build_object('title', coalesce(t.title, 'Deleted trip'), 'travelers', count(*))
                                  from seats
                                  left join trips t on t.id = seats.trip_id
                                 where seats.tenant_id = tn.id
                                 group by seats.trip_id, t.title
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


