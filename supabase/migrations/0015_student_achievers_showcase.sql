-- SAHAR INSTITUTE — Migration 0015: Student Achievers Showcase Editorial Fields
-- Additive, non-destructive migration extending public.public_results.
-- Safe to run multiple times; preserves all existing records and RLS policies.

alter table public.public_results
  add column if not exists course text not null default '',
  add column if not exists academic_session text not null default '',
  add column if not exists achievement_title text not null default '',
  add column if not exists achievement_badge text not null default '',
  add column if not exists success_story text not null default '',
  add column if not exists preparation_journey text not null default '';

create index if not exists idx_public_results_showcase_active
  on public.public_results (is_published, permission_confirmed, is_archived, display_order asc, exam_year desc);
