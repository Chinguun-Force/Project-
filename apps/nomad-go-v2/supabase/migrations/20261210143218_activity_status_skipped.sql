-- Guides can skip a live activity (weather, road closure…) instead of deleting it.
-- Kept in its own migration: a new enum value cannot be used in the same transaction.
ALTER TYPE public.activity_status ADD VALUE IF NOT EXISTS 'skipped';
