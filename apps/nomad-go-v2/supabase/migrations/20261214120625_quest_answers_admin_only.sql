-- Plain-text correct answers for quiz/choice quests, readable by admins only.
-- quest_data keeps just a hash (tourists can read quest_data); answers live here.
create table if not exists public.quest_answers (
  quest_id uuid primary key references public.quests(id) on delete cascade,
  answer_text text,
  correct_option_id text,
  updated_at timestamptz not null default now()
);

comment on table public.quest_answers is
  'Admin-only: correct answer for quiz (answer_text) / choice (correct_option_id) quests. No RLS policies: only the service role can read or write.';

alter table public.quest_answers enable row level security;
revoke all on public.quest_answers from anon, authenticated;

-- Backfill choice-style quests from their stored hash (option ids are short, e.g. "a").
insert into public.quest_answers (quest_id, correct_option_id)
select qd.quest_id, opt->>'id'
from public.quest_data qd
cross join lateral jsonb_array_elements(coalesce(qd.choice_data, qd.quiz_data)->'options') opt
where coalesce(qd.choice_data, qd.quiz_data) ? 'answerHash'
  and encode(extensions.digest(lower(trim(opt->>'id')), 'sha256'), 'hex')
      = coalesce(qd.choice_data, qd.quiz_data)->>'answerHash'
on conflict (quest_id) do nothing;
