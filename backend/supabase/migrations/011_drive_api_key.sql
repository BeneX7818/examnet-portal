-- Private settings (e.g. the Google Drive API key). Only the teacher login can read them.
create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon;
grant select on public.app_secrets to authenticated;
drop policy if exists "Teacher reads secrets" on public.app_secrets;
create policy "Teacher reads secrets" on public.app_secrets
  for select to authenticated
  using (auth.jwt() ->> 'email' = 'teacher@examnet.local');
