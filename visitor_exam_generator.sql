-- Visitor practice exams. Run once in Supabase SQL Editor.
create table if not exists public.visitor_exams (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('JSS3','SS3')),
  subject text not null,
  question_count smallint not null check (question_count in (10,20,40)),
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  created_at timestamptz not null default now()
);
alter table public.visitor_exams drop constraint if exists visitor_exams_level_check;
alter table public.visitor_exams add constraint visitor_exams_level_check
  check (level in ('JSS3','SS3')) not valid;
alter table public.visitor_exams enable row level security;
revoke all on public.visitor_exams from public, anon, authenticated;
grant select, insert on public.visitor_exams to service_role;
create index if not exists visitor_exams_created_at on public.visitor_exams (created_at);

create table if not exists public.visitor_exam_usage (
  ip_hash text not null,
  usage_date date not null,
  generation_count smallint not null default 0,
  primary key (ip_hash, usage_date)
);
create index if not exists visitor_exam_usage_date on public.visitor_exam_usage (usage_date);
alter table public.visitor_exam_usage enable row level security;
revoke all on public.visitor_exam_usage from public, anon, authenticated;
grant select, insert, update, delete on public.visitor_exam_usage to service_role;

create or replace function public.consume_visitor_exam_quota(p_ip_hash text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count smallint;
begin
  if length(p_ip_hash) <> 64 or p_limit < 1 then
    raise exception 'Invalid visitor quota request';
  end if;

  delete from public.visitor_exam_usage
  where usage_date < ((now() at time zone 'utc')::date - 30);
  delete from public.visitor_exams
  where created_at < now() - interval '30 days';

  insert into public.visitor_exam_usage(ip_hash, usage_date, generation_count)
  values (p_ip_hash, (now() at time zone 'utc')::date, 1)
  on conflict (ip_hash, usage_date) do update
  set generation_count = public.visitor_exam_usage.generation_count + 1
  where public.visitor_exam_usage.generation_count < p_limit
  returning generation_count into v_count;

  return v_count is not null;
end;
$$;
revoke all on function public.consume_visitor_exam_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_visitor_exam_quota(text, integer) to service_role;

create table if not exists public.visitor_subject_assignments (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  level text not null check (level in ('JSS3','SS3')),
  subject text not null check (length(btrim(subject)) between 1 and 80),
  subject_key text generated always as (lower(btrim(subject))) stored,
  created_at timestamptz not null default now(),
  unique (level, subject_key, teacher_id)
);
alter table public.visitor_subject_assignments enable row level security;
revoke all on public.visitor_subject_assignments from public, anon, authenticated;
grant select, insert, delete on public.visitor_subject_assignments to authenticated;
grant usage, select on sequence public.visitor_subject_assignments_id_seq to authenticated;

drop policy if exists visitor_assignments_select on public.visitor_subject_assignments;
create policy visitor_assignments_select on public.visitor_subject_assignments
  for select to authenticated using (is_admin() or teacher_id = auth.uid());
drop policy if exists visitor_assignments_insert on public.visitor_subject_assignments;
create policy visitor_assignments_insert on public.visitor_subject_assignments
  for insert to authenticated with check (is_admin());
drop policy if exists visitor_assignments_delete on public.visitor_subject_assignments;
create policy visitor_assignments_delete on public.visitor_subject_assignments
  for delete to authenticated using (is_admin());

create table if not exists public.visitor_question_bank (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  level text not null check (level in ('JSS3','SS3')),
  subject text not null check (length(btrim(subject)) between 1 and 80),
  subject_key text generated always as (lower(btrim(subject))) stored,
  prompt text not null check (length(btrim(prompt)) between 1 and 1200),
  choices jsonb not null check (
    jsonb_typeof(choices) = 'object'
    and jsonb_object_length(choices) = 4
    and choices ?& array['A','B','C','D']
    and jsonb_typeof(choices->'A') = 'string'
    and jsonb_typeof(choices->'B') = 'string'
    and jsonb_typeof(choices->'C') = 'string'
    and jsonb_typeof(choices->'D') = 'string'
    and length(btrim(choices->>'A')) between 1 and 500
    and length(btrim(choices->>'B')) between 1 and 500
    and length(btrim(choices->>'C')) between 1 and 500
    and length(btrim(choices->>'D')) between 1 and 500
  ),
  answer text not null check (answer in ('A','B','C','D')),
  explanation text not null check (length(btrim(explanation)) between 1 and 1200),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists visitor_question_bank_pool
  on public.visitor_question_bank(level, subject_key, status, created_at);
alter table public.visitor_question_bank enable row level security;
revoke all on public.visitor_question_bank from public, anon, authenticated;
grant select, insert, update on public.visitor_question_bank to authenticated;
grant usage, select on sequence public.visitor_question_bank_id_seq to authenticated;

drop policy if exists visitor_question_bank_select on public.visitor_question_bank;
create policy visitor_question_bank_select on public.visitor_question_bank
  for select to authenticated using (is_admin() or teacher_id = auth.uid());
drop policy if exists visitor_question_bank_insert on public.visitor_question_bank;
create policy visitor_question_bank_insert on public.visitor_question_bank
  for insert to authenticated with check (
    teacher_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'teacher' and p.status = 'approved'
    )
    and exists (
      select 1 from public.visitor_subject_assignments a
      where a.teacher_id = auth.uid()
        and a.level = visitor_question_bank.level
        and a.subject_key = visitor_question_bank.subject_key
    )
  );
drop policy if exists visitor_question_bank_update on public.visitor_question_bank;
create policy visitor_question_bank_update on public.visitor_question_bank
  for update to authenticated using (is_admin()) with check (is_admin());

create or replace function public.get_public_visitor_subjects()
returns table(level text, subject text)
language sql
security definer
set search_path = public, pg_temp
as $$
  select distinct a.level, a.subject
  from public.visitor_subject_assignments a
  join public.profiles p on p.id = a.teacher_id
  where p.role = 'teacher' and p.status = 'approved'
  order by a.level, a.subject $$;
revoke all on function public.get_public_visitor_subjects() from public;
grant execute on function public.get_public_visitor_subjects() to anon, authenticated, service_role;

create or replace function public.get_visitor_question_pool(p_level text, p_subject text, p_count integer)
returns table(id bigint, prompt text, choices jsonb, answer text, explanation text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_level not in ('JSS3','SS3') or p_count < 1 or p_count > 40 then
    raise exception 'Invalid visitor question pool request';
  end if;
  return query
    select q.id, q.prompt, q.choices, q.answer, q.explanation
    from public.visitor_question_bank q
    join public.visitor_subject_assignments a
      on a.teacher_id = q.teacher_id and a.level = q.level and a.subject_key = q.subject_key
    join public.profiles p on p.id = q.teacher_id
    where q.level = p_level and q.subject_key = lower(btrim(p_subject))
      and q.status = 'approved' and p.role = 'teacher' and p.status = 'approved'
    order by random()
    limit p_count;
end;
$$;
revoke all on function public.get_visitor_question_pool(text, text, integer) from public, anon, authenticated;
grant execute on function public.get_visitor_question_pool(text, text, integer) to service_role;
