-- Swipe deck: very short facts, each led by one number/keyword. [{ "stat": "999", "text": "шат ..." }]
alter table public.missions add column if not exists fact_cards jsonb not null default '[]'::jsonb;
comment on column public.missions.fact_cards is 'Swipe cards: [{stat, text}] — stat is a short number/keyword, text <= ~10 words.';
