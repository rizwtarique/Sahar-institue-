-- SAHAR INSTITUTE — Migration 0007: Phase 2 Academic Core
-- Additive, idempotent, non-destructive migration. Apply after 0001–0006.

-- 1. Academic Sessions (e.g., 2026-27)
create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('planned', 'active', 'completed')),
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_sessions_date_order check (end_date >= start_date)
);

create index if not exists idx_academic_sessions_status on public.academic_sessions(status, is_current desc);

-- 2. Normalized Subjects linked to Courses
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  name text not null,
  code text,
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_subjects_course_name_unique
  on public.subjects(course_id, lower(name));

create index if not exists idx_subjects_course_active on public.subjects(course_id, is_active);

-- 3. Physical Classrooms (Batla House Campus)
create table if not exists public.classrooms (
  id uuid primary key default gen_random_uuid(),
  room_name text not null unique,
  building text not null default 'Batla House Campus',
  capacity integer not null default 45 check (capacity > 0 and capacity <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Extend public.batches cleanly (preserving 0001 columns)
alter table public.batches
  add column if not exists session_id uuid references public.academic_sessions(id) on delete set null,
  add column if not exists batch_code text,
  add column if not exists status text not null default 'active',
  add column if not exists capacity integer not null default 60,
  add column if not exists room_default text not null default '',
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'batches_status_check'
  ) then
    alter table public.batches
      add constraint batches_status_check check (status in ('planned', 'active', 'completed', 'archived'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'batches_capacity_check'
  ) then
    alter table public.batches
      add constraint batches_capacity_check check (capacity > 0 and capacity <= 500);
  end if;
end $$;

create unique index if not exists idx_batches_code_unique
  on public.batches(batch_code)
  where batch_code is not null;

create index if not exists idx_batches_course_session on public.batches(course_id, session_id, is_active);

-- 5. Normalized Student Batch Enrollments
create table if not exists public.batch_students (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  joined_at date not null default current_date,
  status text not null default 'active' check (status in ('active', 'transferred', 'completed', 'dropped')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(student_id, batch_id)
);

create index if not exists idx_batch_students_batch_status on public.batch_students(batch_id, status);
create index if not exists idx_batch_students_student_status on public.batch_students(student_id, status);

-- Backfill existing legacy students.batch_id into normalized batch_students (safe & idempotent)
insert into public.batch_students (student_id, batch_id, joined_at, status)
select s.id, s.batch_id, coalesce(s.admission_date, s.created_at::date, current_date), 'active'
from public.students s
where s.batch_id is not null
on conflict (student_id, batch_id) do nothing;

-- 6. Explicit Faculty Batch & Subject Assignments
create table if not exists public.faculty_assignments (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null references public.faculty(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  is_primary boolean not null default true,
  assigned_at timestamptz not null default now(),
  unique(faculty_id, batch_id, subject_id)
);

create index if not exists idx_faculty_assignments_faculty on public.faculty_assignments(faculty_id);
create index if not exists idx_faculty_assignments_batch on public.faculty_assignments(batch_id);

-- 7. Updated-at triggers (reuse set_updated_at from 0002 if present)
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_academic_sessions_updated_at on public.academic_sessions;
    create trigger trg_academic_sessions_updated_at
      before update on public.academic_sessions
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_subjects_updated_at on public.subjects;
    create trigger trg_subjects_updated_at
      before update on public.subjects
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_classrooms_updated_at on public.classrooms;
    create trigger trg_classrooms_updated_at
      before update on public.classrooms
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_batches_updated_at on public.batches;
    create trigger trg_batches_updated_at
      before update on public.batches
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_batch_students_updated_at on public.batch_students;
    create trigger trg_batch_students_updated_at
      before update on public.batch_students
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 8. Role & Scope Helper Functions (SECURITY DEFINER with pinned search_path)
create or replace function public.current_student_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select s.id
  from public.students s
  join public.profiles p on p.id = s.profile_id
  where s.profile_id = auth.uid()
    and p.role = 'student'
    and p.is_active = true
  limit 1;
$$;

create or replace function public.current_faculty_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select f.id
  from public.faculty f
  join public.profiles p on p.id = f.profile_id
  where f.profile_id = auth.uid()
    and p.role = 'faculty'
    and p.is_active = true
  limit 1;
$$;

create or replace function public.is_student_in_batch(target_batch_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.batch_students bs
    where bs.student_id = public.current_student_id()
      and bs.batch_id = target_batch_id
      and bs.status = 'active'
  ) or exists (
    select 1
    from public.students s
    where s.id = public.current_student_id()
      and s.batch_id = target_batch_id
  );
$$;

create or replace function public.is_faculty_assigned_batch(target_batch_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.faculty_assignments fa
    where fa.faculty_id = public.current_faculty_id()
      and fa.batch_id = target_batch_id
  );
$$;

-- 9. Enable Row Level Security & Scoped Policies
alter table public.academic_sessions enable row level security;
alter table public.subjects enable row level security;
alter table public.classrooms enable row level security;
alter table public.batch_students enable row level security;
alter table public.faculty_assignments enable row level security;

drop policy if exists "Academic sessions read" on public.academic_sessions;
create policy "Academic sessions read"
  on public.academic_sessions for select
  using (public.is_admin() or public.is_active_faculty() or public.is_active_student());

drop policy if exists "Admins manage academic_sessions" on public.academic_sessions;
create policy "Admins manage academic_sessions"
  on public.academic_sessions for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Subjects read" on public.subjects;
create policy "Subjects read"
  on public.subjects for select
  using (
    public.is_admin()
    or public.is_active_faculty()
    or public.is_active_student()
    or exists (
      select 1 from public.courses c
      where c.id = public.subjects.course_id and c.is_published = true
    )
  );

drop policy if exists "Admins manage subjects" on public.subjects;
create policy "Admins manage subjects"
  on public.subjects for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Classrooms read" on public.classrooms;
create policy "Classrooms read"
  on public.classrooms for select
  using (public.is_admin() or public.is_active_faculty() or public.is_active_student());

drop policy if exists "Admins manage classrooms" on public.classrooms;
create policy "Admins manage classrooms"
  on public.classrooms for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Batch students scoped read" on public.batch_students;
create policy "Batch students scoped read"
  on public.batch_students for select
  using (
    public.is_admin()
    or student_id = public.current_student_id()
    or public.is_faculty_assigned_batch(batch_id)
  );

drop policy if exists "Admins manage batch_students" on public.batch_students;
create policy "Admins manage batch_students"
  on public.batch_students for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty assignments scoped read" on public.faculty_assignments;
create policy "Faculty assignments scoped read"
  on public.faculty_assignments for select
  using (
    public.is_admin()
    or faculty_id = public.current_faculty_id()
    or public.is_student_in_batch(batch_id)
  );

drop policy if exists "Admins manage faculty_assignments" on public.faculty_assignments;
create policy "Admins manage faculty_assignments"
  on public.faculty_assignments for all
  using (public.is_admin())
  with check (public.is_admin());

-- Allow assigned Faculty to read students enrolled in their assigned batches only
drop policy if exists "Faculty reads assigned batch students" on public.students;
create policy "Faculty reads assigned batch students"
  on public.students for select
  using (
    exists (
      select 1
      from public.batch_students bs
      where bs.student_id = public.students.id
        and bs.status = 'active'
        and public.is_faculty_assigned_batch(bs.batch_id)
    )
    or (
      public.students.batch_id is not null
      and public.is_faculty_assigned_batch(public.students.batch_id)
    )
  );

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
