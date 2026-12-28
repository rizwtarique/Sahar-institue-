-- SAHAR INSTITUTE — Migration 0010: Phase 5 Google Drive Study Materials
-- Additive, idempotent, non-destructive migration. Apply after 0001–0009.

create table if not exists public.study_materials (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  drive_url text not null,
  material_type text not null check (
    material_type in (
      'pdf_notes',
      'study_document',
      'question_paper',
      'recorded_lecture',
      'reference_material'
    )
  ),
  batch_id uuid not null references public.batches(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  faculty_id uuid references public.faculty(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_study_materials_batch_published
  on public.study_materials(batch_id, is_published, created_at desc);

create index if not exists idx_study_materials_faculty
  on public.study_materials(faculty_id, created_at desc);

create index if not exists idx_study_materials_subject
  on public.study_materials(subject_id, created_at desc);

do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_study_materials_updated_at on public.study_materials;
    create trigger trg_study_materials_updated_at
      before update on public.study_materials
      for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.study_materials enable row level security;

drop policy if exists "Admins manage study_materials" on public.study_materials;
create policy "Admins manage study_materials"
  on public.study_materials for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned study_materials" on public.study_materials;
create policy "Faculty read assigned study_materials"
  on public.study_materials for select
  using (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or public.is_faculty_assigned_batch(batch_id)
    )
  );

drop policy if exists "Faculty insert own assigned study_materials" on public.study_materials;
create policy "Faculty insert own assigned study_materials"
  on public.study_materials for insert
  with check (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
    and public.is_faculty_assigned_batch(batch_id)
  );

drop policy if exists "Faculty update own assigned study_materials" on public.study_materials;
create policy "Faculty update own assigned study_materials"
  on public.study_materials for update
  using (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
  )
  with check (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
    and public.is_faculty_assigned_batch(batch_id)
  );

drop policy if exists "Faculty delete own study_materials" on public.study_materials;
create policy "Faculty delete own study_materials"
  on public.study_materials for delete
  using (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
  );

drop policy if exists "Students read published batch study_materials" on public.study_materials;
create policy "Students read published batch study_materials"
  on public.study_materials for select
  using (
    is_published = true
    and public.is_active_student()
    and public.is_student_in_batch(batch_id)
  );

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
