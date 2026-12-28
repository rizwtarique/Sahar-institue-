-- SAHAR INSTITUTE — Migration 0009: Phase 4 Attendance Management & Audited Corrections
-- Additive, idempotent, non-destructive migration. Apply after 0001–0008.

-- 1. Extend existing public.attendance table with session-level keys & Excused status
do $$
declare
  c_name text;
begin
  -- Drop any pre-existing status check constraint (e.g. from 0001_initial_schema.sql)
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.attendance'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.attendance drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.attendance
  add constraint attendance_status_check
  check (status in ('present', 'absent', 'late', 'excused'));

alter table public.attendance
  add column if not exists batch_id uuid references public.batches(id) on delete cascade,
  add column if not exists class_session_id uuid references public.class_sessions(id) on delete cascade,
  add column if not exists subject_id uuid references public.subjects(id) on delete set null,
  add column if not exists faculty_id uuid references public.faculty(id) on delete set null,
  add column if not exists remarks text not null default '',
  add column if not exists marked_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Enforce one attendance record per student per scheduled class session on a given class_date
-- (PostgreSQL treats NULL class_session_id as distinct, preserving legacy rows)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'uq_attendance_student_session_date'
  ) then
    alter table public.attendance
      add constraint uq_attendance_student_session_date
      unique (student_id, class_session_id, class_date);
  end if;
end $$;

create index if not exists idx_attendance_batch_date
  on public.attendance(batch_id, class_date desc);

create index if not exists idx_attendance_session_date
  on public.attendance(class_session_id, class_date desc);

create index if not exists idx_attendance_faculty_date
  on public.attendance(faculty_id, class_date desc);

-- 2. Audited Attendance Corrections (immutable history when Admin overrides a status)
create table if not exists public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  old_status text not null check (old_status in ('present', 'absent', 'late', 'excused')),
  new_status text not null check (new_status in ('present', 'absent', 'late', 'excused')),
  reason text not null,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_corrections_attendance
  on public.attendance_corrections(attendance_id, created_at desc);

create index if not exists idx_attendance_corrections_created
  on public.attendance_corrections(created_at desc);

-- 3. Updated-at trigger for attendance
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_attendance_updated_at on public.attendance;
    create trigger trg_attendance_updated_at
      before update on public.attendance
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 4. Row-Level Security Policies
alter table public.attendance enable row level security;
alter table public.attendance_corrections enable row level security;

drop policy if exists "Admins manage attendance" on public.attendance;
create policy "Admins manage attendance"
  on public.attendance for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned attendance" on public.attendance;
create policy "Faculty read assigned attendance"
  on public.attendance for select
  using (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or (batch_id is not null and public.is_faculty_assigned_batch(batch_id))
    )
  );

drop policy if exists "Faculty write assigned attendance" on public.attendance;
create policy "Faculty write assigned attendance"
  on public.attendance for insert
  with check (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or (batch_id is not null and public.is_faculty_assigned_batch(batch_id))
    )
  );

drop policy if exists "Faculty update assigned attendance" on public.attendance;
create policy "Faculty update assigned attendance"
  on public.attendance for update
  using (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or (batch_id is not null and public.is_faculty_assigned_batch(batch_id))
    )
  )
  with check (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or (batch_id is not null and public.is_faculty_assigned_batch(batch_id))
    )
  );

-- Preserve student read-own isolation (0001 created "Student reads own attendance")
drop policy if exists "Student reads own attendance" on public.attendance;
create policy "Student reads own attendance"
  on public.attendance for select
  using (
    exists (
      select 1 from public.students s
      where s.id = attendance.student_id
        and s.profile_id = auth.uid()
    )
  );

drop policy if exists "Admins manage attendance_corrections" on public.attendance_corrections;
create policy "Admins manage attendance_corrections"
  on public.attendance_corrections for all
  using (public.is_admin())
  with check (public.is_admin());

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
