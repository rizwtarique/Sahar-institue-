-- SAHAR INSTITUTE — Migration 0004: Admin CMS (Faculty & Results) + Optimized Media Storage
-- Additive, non-destructive migration. Preserves all existing records and constraints.
-- Apply after 0001_initial_schema.sql, 0002_hardening_and_audit.sql, and 0003_admin_rbac.sql.

-- 1. Extend public.faculty for full CMS management
alter table public.faculty
  add column if not exists designation text not null default '',
  add column if not exists achievements text not null default '',
  add column if not exists photo_thumb_url text,
  add column if not exists photo_detail_url text,
  add column if not exists photo_blur text,
  add column if not exists display_order integer not null default 0,
  add column if not exists is_archived boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_faculty_updated_at on public.faculty;
create trigger trg_faculty_updated_at
  before update on public.faculty
  for each row execute function public.set_updated_at();

create index if not exists idx_faculty_public_order
  on public.faculty (is_published, is_archived, display_order asc, created_at asc);

-- Tighten public read policy to exclude archived faculty
drop policy if exists "Public reads published faculty" on public.faculty;
create policy "Public reads published faculty"
  on public.faculty for select
  using ((is_published = true and is_archived = false) or public.is_admin());

-- 2. Extend public.public_results for full CMS management
alter table public.public_results
  add column if not exists percentile text not null default '',
  add column if not exists stream_note text not null default 'Classroom Program',
  add column if not exists photo_thumb_url text,
  add column if not exists photo_detail_url text,
  add column if not exists photo_blur text,
  add column if not exists display_order integer not null default 0,
  add column if not exists is_archived boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_public_results_updated_at on public.public_results;
create trigger trg_public_results_updated_at
  before update on public.public_results
  for each row execute function public.set_updated_at();

create index if not exists idx_public_results_public_order
  on public.public_results (is_published, permission_confirmed, is_archived, exam_year desc, display_order asc, created_at desc);

create index if not exists idx_public_results_program_year
  on public.public_results (program, exam_year desc);

-- Tighten public read policy to require published + confirmed permission + not archived
drop policy if exists "Public reads verified published results" on public.public_results;
create policy "Public reads verified published results"
  on public.public_results for select
  using (
    (is_published = true and permission_confirmed = true and is_archived = false)
    or public.is_admin()
  );

-- Keep explicit database-level check: cannot publish without permission
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'publish_requires_permission'
  ) then
    alter table public.public_results
      add constraint publish_requires_permission
      check (not is_published or permission_confirmed = true);
  end if;
end $$;

-- 3. Provision Supabase Storage bucket for optimized WebP faculty & result photographs
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sahar-media',
  'sahar-media',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- Storage RLS policies: public read only; admin-only upload, replace, and delete
drop policy if exists "Public reads sahar-media images" on storage.objects;
create policy "Public reads sahar-media images"
  on storage.objects for select
  using (bucket_id = 'sahar-media');

drop policy if exists "Only admins upload sahar-media images" on storage.objects;
create policy "Only admins upload sahar-media images"
  on storage.objects for insert
  with check (bucket_id = 'sahar-media' and public.is_admin());

drop policy if exists "Only admins update sahar-media images" on storage.objects;
create policy "Only admins update sahar-media images"
  on storage.objects for update
  using (bucket_id = 'sahar-media' and public.is_admin())
  with check (bucket_id = 'sahar-media' and public.is_admin());

drop policy if exists "Only admins delete sahar-media images" on storage.objects;
create policy "Only admins delete sahar-media images"
  on storage.objects for delete
  using (bucket_id = 'sahar-media' and public.is_admin());
