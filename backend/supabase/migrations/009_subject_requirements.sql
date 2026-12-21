-- Run once in the Supabase SQL Editor, after 008.
alter table public.subjects add column if not exists requirement text not null default 'either'
  check (requirement in ('files', 'video', 'both', 'either'));
grant update on public.subjects to authenticated;
drop policy if exists "teacher edits subjects" on public.subjects;
create policy "teacher edits subjects" on public.subjects for update to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local')
  with check (auth.jwt() ->> 'email' = 'teacher@examnet.local');
