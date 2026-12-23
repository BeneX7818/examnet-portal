-- Private records: only the teacher login can read or change them.
alter table public.exam_registrations drop constraint if exists exam_registrations_name_key;
drop index if exists public.exam_registrations_name_key;
-- Yes/no duplicate check, so students never need to read the records.
create or replace function public.has_submission(p_name text, p_room text, p_subject text)
returns boolean language sql stable security definer set search_path = public as $$
  with wanted as (
    select string_agg(w, ' ' order by w collate "C") as k
    from regexp_split_to_table(regexp_replace(upper(p_name), '[^[:alpha:][:space:]]', ' ', 'g'), '\s+') w
    where w <> ''
  )
  select exists (
    select 1 from public.exam_registrations r, wanted
    where r.room_number = p_room and r.subject = p_subject
      and r.term_id = (select id from public.exam_terms where is_active limit 1)
      and (select string_agg(w, ' ' order by w collate "C")
           from regexp_split_to_table(regexp_replace(upper(r.full_name), '[^[:alpha:][:space:]]', ' ', 'g'), '\s+') w
           where w <> '') = wanted.k
  );
$$;
grant execute on function public.has_submission(text, text, text) to anon, authenticated;
-- Only the teacher can read the records.
begin;
drop policy if exists "Allow public selects" on public.exam_registrations;
drop policy if exists "Teacher reads records" on public.exam_registrations;
create policy "Teacher reads records" on public.exam_registrations
  for select to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local');
commit;
drop policy if exists "Allow public updates" on public.exam_registrations;
drop policy if exists "Allow public deletes" on public.exam_registrations;
drop policy if exists "Allow public upsert exam_config" on public.exam_config;
drop policy if exists "Allow public update exam_config" on public.exam_config;
drop policy if exists "Teacher updates" on public.exam_registrations;
create policy "Teacher updates" on public.exam_registrations for update to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local')
  with check (auth.jwt() ->> 'email' = 'teacher@examnet.local');
drop policy if exists "Teacher deletes" on public.exam_registrations;
create policy "Teacher deletes" on public.exam_registrations for delete to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local');
drop policy if exists "Teacher adds config" on public.exam_config;
create policy "Teacher adds config" on public.exam_config for insert to authenticated
  with check (auth.jwt() ->> 'email' = 'teacher@examnet.local');
drop policy if exists "Teacher updates config" on public.exam_config;
create policy "Teacher updates config" on public.exam_config for update to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local')
  with check (auth.jwt() ->> 'email' = 'teacher@examnet.local');
revoke execute on function public.start_new_term(text) from public, anon;
revoke execute on function public.set_active_term(uuid) from public, anon;
revoke execute on function public.rename_term(uuid, text) from public, anon;
