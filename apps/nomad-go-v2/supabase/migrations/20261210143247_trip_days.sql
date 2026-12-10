-- Day-based itineraries: a trip has N days; each day has a title/location and its own activities.
-- Restores the "Day 1 · Zhangjiajie → activities" structure lost when journey_days/steps
-- were replaced by a flat master_activities list (June 2026).

-- 1. Days of a trip template
CREATE TABLE IF NOT EXISTS public.trip_days (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  day_number  INTEGER NOT NULL CHECK (day_number >= 1),
  title       TEXT NOT NULL DEFAULT '',
  location    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT trip_days_unique UNIQUE (trip_id, day_number)
);

CREATE TRIGGER trip_days_set_updated_at
  BEFORE UPDATE ON public.trip_days
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Activities belong to a day, with an optional time and note (template + live copy)
ALTER TABLE public.master_activities
  ADD COLUMN IF NOT EXISTS day_number  INTEGER NOT NULL DEFAULT 1 CHECK (day_number >= 1),
  ADD COLUMN IF NOT EXISTS start_time  TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT;

ALTER TABLE public.room_activities
  ADD COLUMN IF NOT EXISTS day_number  INTEGER NOT NULL DEFAULT 1 CHECK (day_number >= 1),
  ADD COLUMN IF NOT EXISTS start_time  TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS status_note TEXT; -- e.g. why the guide skipped or moved it

CREATE INDEX IF NOT EXISTS idx_master_activities_trip_day
  ON public.master_activities (trip_id, day_number, default_sequence_order);
CREATE INDEX IF NOT EXISTS idx_room_activities_room_day
  ON public.room_activities (room_id, day_number, sequence_order);

-- 3. A departure knows its first day, so the app can show "today"
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS start_date DATE;

-- 4. Backfill: one row per day for every existing trip (titles left for the moderator)
INSERT INTO public.trip_days (trip_id, day_number, title)
SELECT t.id, d, 'Day ' || d
FROM public.trips t
CROSS JOIN LATERAL generate_series(1, GREATEST(COALESCE(t.duration_days, 1), 1)) AS d
ON CONFLICT (trip_id, day_number) DO NOTHING;

-- 5. Clone copies day, time and note into the room
CREATE OR REPLACE FUNCTION public.clone_trip_to_room_internal(
  target_room_id UUID,
  source_trip_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room_trip_id UUID;
  v_inserted     INTEGER;
BEGIN
  IF target_room_id IS NULL OR source_trip_id IS NULL THEN
    RAISE EXCEPTION 'target_room_id and source_trip_id are required';
  END IF;

  SELECT r.trip_id INTO v_room_trip_id FROM public.rooms r WHERE r.id = target_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room % not found', target_room_id;
  END IF;
  IF v_room_trip_id <> source_trip_id THEN
    RAISE EXCEPTION 'Room % is bound to trip %, not %', target_room_id, v_room_trip_id, source_trip_id;
  END IF;
  IF EXISTS (SELECT 1 FROM public.room_activities ra WHERE ra.room_id = target_room_id) THEN
    RAISE EXCEPTION 'Room % already has activities; clone aborted to prevent duplicates', target_room_id;
  END IF;

  INSERT INTO public.room_activities
    (room_id, name, sequence_order, status, day_number, start_time, description)
  SELECT target_room_id, ma.name, ma.default_sequence_order, 'pending'::public.activity_status,
         ma.day_number, ma.start_time, ma.description
  FROM public.master_activities ma
  WHERE ma.trip_id = source_trip_id
  ORDER BY ma.day_number, ma.default_sequence_order;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

-- Internal helper: callable only by the room-created trigger (it already was never meant for clients)
REVOKE EXECUTE ON FUNCTION public.clone_trip_to_room_internal(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- 6. Row level security for trip_days (mirrors master_activities)
ALTER TABLE public.trip_days ENABLE ROW LEVEL SECURITY;

CREATE POLICY trip_days_admin_all ON public.trip_days
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY trip_days_moderator_manage ON public.trip_days
  FOR ALL TO authenticated
  USING (public.is_company_moderator() AND public.trip_tenant_id(trip_id) = public.current_profile_tenant_id())
  WITH CHECK (public.is_company_moderator() AND public.trip_tenant_id(trip_id) = public.current_profile_tenant_id());

-- Anyone signed in can read days of published trips; room members and guides can read their room's trip
CREATE POLICY trip_days_read ON public.trip_days
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.is_published = true)
    OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.trip_id = trip_days.trip_id AND public.can_access_room(r.id))
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_days TO authenticated;
GRANT ALL ON public.trip_days TO service_role;

-- 7. A room closes when every activity is completed OR skipped
CREATE OR REPLACE FUNCTION public.sync_room_status_from_activities()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room_id UUID;
  v_total INT;
  v_done INT;
BEGIN
  v_room_id := COALESCE(NEW.room_id, OLD.room_id);

  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE status::text IN ('completed', 'skipped'))
  INTO v_total, v_done
  FROM public.room_activities
  WHERE room_id = v_room_id;

  IF v_total > 0 AND v_total = v_done THEN
    UPDATE public.rooms SET status = 'archived'::public.room_status
    WHERE id = v_room_id AND status <> 'archived'::public.room_status;
  ELSE
    UPDATE public.rooms SET status = 'active'::public.room_status
    WHERE id = v_room_id AND status = 'archived'::public.room_status;
  END IF;

  RETURN NULL;
END;
$$;

-- 8. Tourists cannot complete a skipped activity
CREATE OR REPLACE FUNCTION public.tourist_complete_room_activity(p_activity_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_act public.room_activities%ROWTYPE;
  v_xp INTEGER := 25;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_act FROM public.room_activities WHERE id = p_activity_id;
  IF v_act.id IS NULL THEN
    RAISE EXCEPTION 'Activity not found';
  END IF;
  IF NOT public.is_room_member(v_act.room_id) THEN
    RAISE EXCEPTION 'Not a member of this expedition';
  END IF;
  IF v_act.status::text = 'skipped' THEN
    RAISE EXCEPTION 'This activity was skipped by your guide';
  END IF;
  IF v_act.status = 'completed'::public.activity_status THEN
    RAISE EXCEPTION 'Activity already completed';
  END IF;
  IF v_act.status IS DISTINCT FROM 'in_progress'::public.activity_status THEN
    RAISE EXCEPTION 'Activity is not ready to complete yet';
  END IF;

  UPDATE public.room_activities
  SET status = 'completed'::public.activity_status, updated_at = timezone('utc', now())
  WHERE id = p_activity_id;

  RETURN jsonb_build_object('xp_reward', v_xp, 'activity_id', p_activity_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.tourist_complete_room_activity(UUID) FROM anon;
