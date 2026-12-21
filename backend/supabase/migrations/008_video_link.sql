-- Run once in the Supabase SQL Editor, after 007.
alter table public.exam_registrations add column if not exists video_link text;
alter table public.exam_registrations drop constraint if exists video_link_is_drive;
alter table public.exam_registrations add constraint video_link_is_drive
  check (video_link is null or video_link ~ '^https://(drive|docs)\.google\.com/[^\s"''<>]+$');
