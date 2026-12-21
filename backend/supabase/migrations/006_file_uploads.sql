-- Run once in the Supabase SQL Editor.
alter table public.exam_registrations add column if not exists files jsonb not null default '[]';

insert into storage.buckets (id, name, public, file_size_limit)
values ('submissions', 'submissions', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "students upload" on storage.objects;
create policy "students upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'submissions');
drop policy if exists "teacher reads" on storage.objects;
create policy "teacher reads" on storage.objects for select to authenticated
  using (bucket_id = 'submissions' and auth.jwt() ->> 'email' = 'teacher@examnet.local');
drop policy if exists "teacher deletes" on storage.objects;
create policy "teacher deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'submissions' and auth.jwt() ->> 'email' = 'teacher@examnet.local');
