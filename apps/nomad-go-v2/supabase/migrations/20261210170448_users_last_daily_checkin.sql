-- Server-side once-per-day Road Blessing (written only by the service role).
alter table public.users add column if not exists last_daily_checkin date;
