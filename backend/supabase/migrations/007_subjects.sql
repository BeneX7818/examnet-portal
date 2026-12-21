-- Run once in the Supabase SQL Editor, after 006.
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.subjects enable row level security;
grant select on public.subjects to anon, authenticated;
grant insert, delete on public.subjects to authenticated;

drop policy if exists "anyone reads subjects" on public.subjects;
create policy "anyone reads subjects" on public.subjects for select using (true);
drop policy if exists "teacher adds subjects" on public.subjects;
create policy "teacher adds subjects" on public.subjects for insert to authenticated
  with check (auth.jwt() ->> 'email' = 'teacher@examnet.local');
drop policy if exists "teacher removes subjects" on public.subjects;
create policy "teacher removes subjects" on public.subjects for delete to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local');

alter table public.exam_registrations add column if not exists subject text;

-- One submission per student per SUBJECT (was: per room), each semester.
drop index if exists public.exam_registrations_name_room_key;
create unique index if not exists exam_registrations_name_subject_key
  on public.exam_registrations (term_id, room_number, lower(full_name), subject)
  where subject is not null;
