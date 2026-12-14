-- Read-before-you-go content for each sight: history, fun facts, visit tips.
alter table public.missions
  add column if not exists history text,
  add column if not exists fun_facts text[] not null default '{}',
  add column if not exists visit_tips text,
  add column if not exists content_sources jsonb not null default '[]'::jsonb;

comment on column public.missions.history is 'Short history of the place (2-4 paragraphs, Mongolian for now).';
comment on column public.missions.fun_facts is 'Interesting facts shown as a list.';
comment on column public.missions.visit_tips is 'Practical tips before visiting.';
comment on column public.missions.content_sources is 'Array of {title, url} the content was checked against.';
