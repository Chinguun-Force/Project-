-- 1. Pin search_path on the three functions the security advisor flagged.
alter function public.set_updated_at() set search_path = public;
alter function public.validate_room_trip_tenant() set search_path = public;
alter function public.touch_push_subscriptions_updated_at() set search_path = public;

-- 2. Logged-out visitors may not call any SECURITY DEFINER function.
--    (authenticated and service_role keep their explicit grants.)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;

-- 3. Trigger functions are never called directly.
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.on_room_created_clone_activities() from authenticated;
revoke execute on function public.sync_room_status_from_activities() from authenticated;

-- 4. New functions in public no longer get EXECUTE for everyone by default.
alter default privileges in schema public revoke execute on functions from public, anon;

-- 5. Logged-out visitors get no table rights on users (RLS already blocked them; this removes the grant).
revoke all on public.users from anon;
