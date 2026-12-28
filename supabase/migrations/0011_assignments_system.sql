-- SAHAR INSTITUTE — Migration 0011: Phase 6 Assignments, Homework Submissions & Evaluation
-- Additive, idempotent, non-destructive migration. Apply after 0001–0010.

-- 1. Assignments Table
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  batch_id uuid not null references public.batches(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  faculty_id uuid references public.faculty(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  due_date timestamptz not null,
  max_marks numeric(6,2) not null default 20 check (max_marks > 0 and max_marks <= 1000),
  reference_url text not null default '',
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assignments_batch_due
  on public.assignments(batch_id, is_published, due_date asc);

create index if not exists idx_assignments_faculty
  on public.assignments(faculty_id, created_at desc);

-- 2. Student Submissions Table (unique per student per assignment)
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  submission_url text not null default '',
  submission_path text not null default '',
  submission_filename text not null default '',
  submission_notes text not null default '',
  status text not null default 'submitted'
    check (status in ('submitted', 'late', 'evaluated', 'returned')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_submissions_assignment_student unique (assignment_id, student_id)
);

create index if not exists idx_submissions_assignment
  on public.submissions(assignment_id, submitted_at desc);

create index if not exists idx_submissions_student
  on public.submissions(student_id, submitted_at desc);

-- 3. Faculty Evaluation & Marks Table
create table if not exists public.submission_evaluations (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id) on delete cascade,
  marks numeric(6,2) not null check (marks >= 0),
  max_marks numeric(6,2) not null check (max_marks > 0),
  feedback text not null default '',
  faculty_id uuid references public.faculty(id) on delete set null,
  evaluated_by uuid references public.profiles(id) on delete set null,
  evaluated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_submission_eval_marks check (marks <= max_marks)
);

create index if not exists idx_submission_evaluations_faculty
  on public.submission_evaluations(faculty_id, evaluated_at desc);

-- 4. Updated-at triggers
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_assignments_updated_at on public.assignments;
    create trigger trg_assignments_updated_at
      before update on public.assignments
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_submissions_updated_at on public.submissions;
    create trigger trg_submissions_updated_at
      before update on public.submissions
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_submission_evaluations_updated_at on public.submission_evaluations;
    create trigger trg_submission_evaluations_updated_at
      before update on public.submission_evaluations
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 5. Enable Row-Level Security
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_evaluations enable row level security;

-- Assignments RLS
drop policy if exists "Admins manage assignments" on public.assignments;
create policy "Admins manage assignments"
  on public.assignments for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned batch assignments" on public.assignments;
create policy "Faculty read assigned batch assignments"
  on public.assignments for select
  using (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or public.is_faculty_assigned_batch(batch_id)
    )
  );

drop policy if exists "Faculty insert assigned batch assignments" on public.assignments;
create policy "Faculty insert assigned batch assignments"
  on public.assignments for insert
  with check (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
    and public.is_faculty_assigned_batch(batch_id)
  );

drop policy if exists "Faculty update own batch assignments" on public.assignments;
create policy "Faculty update own batch assignments"
  on public.assignments for update
  using (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
  )
  with check (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
    and public.is_faculty_assigned_batch(batch_id)
  );

drop policy if exists "Faculty delete own assignments" on public.assignments;
create policy "Faculty delete own assignments"
  on public.assignments for delete
  using (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
  );

drop policy if exists "Students read published batch assignments" on public.assignments;
create policy "Students read published batch assignments"
  on public.assignments for select
  using (
    is_published = true
    and public.is_active_student()
    and public.is_student_in_batch(batch_id)
  );

-- Submissions RLS
drop policy if exists "Admins manage submissions" on public.submissions;
create policy "Admins manage submissions"
  on public.submissions for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Students read own submissions" on public.submissions;
create policy "Students read own submissions"
  on public.submissions for select
  using (
    public.is_active_student()
    and exists (
      select 1 from public.students s
      where s.id = submissions.student_id
        and s.profile_id = auth.uid()
    )
  );

drop policy if exists "Students insert own batch submissions" on public.submissions;
create policy "Students insert own batch submissions"
  on public.submissions for insert
  with check (
    public.is_active_student()
    and exists (
      select 1 from public.students s
      where s.id = submissions.student_id
        and s.profile_id = auth.uid()
    )
    and exists (
      select 1 from public.assignments a
      where a.id = submissions.assignment_id
        and a.is_published = true
        and public.is_student_in_batch(a.batch_id)
    )
  );

drop policy if exists "Students update own submissions" on public.submissions;
create policy "Students update own submissions"
  on public.submissions for update
  using (
    public.is_active_student()
    and exists (
      select 1 from public.students s
      where s.id = submissions.student_id
        and s.profile_id = auth.uid()
    )
  )
  with check (
    public.is_active_student()
    and exists (
      select 1 from public.students s
      where s.id = submissions.student_id
        and s.profile_id = auth.uid()
    )
  );

drop policy if exists "Faculty read assigned batch submissions" on public.submissions;
create policy "Faculty read assigned batch submissions"
  on public.submissions for select
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.assignments a
      where a.id = submissions.assignment_id
        and (
          a.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(a.batch_id)
        )
    )
  );

-- Submission Evaluations RLS
drop policy if exists "Admins manage submission_evaluations" on public.submission_evaluations;
create policy "Admins manage submission_evaluations"
  on public.submission_evaluations for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty manage evaluations for assigned batches" on public.submission_evaluations;
create policy "Faculty manage evaluations for assigned batches"
  on public.submission_evaluations for all
  using (
    public.is_active_faculty()
    and exists (
      select 1
      from public.submissions sub
      join public.assignments a on a.id = sub.assignment_id
      where sub.id = submission_evaluations.submission_id
        and (
          a.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(a.batch_id)
        )
    )
  )
  with check (
    public.is_active_faculty()
    and exists (
      select 1
      from public.submissions sub
      join public.assignments a on a.id = sub.assignment_id
      where sub.id = submission_evaluations.submission_id
        and (
          a.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(a.batch_id)
        )
    )
  );

drop policy if exists "Students read own submission evaluations" on public.submission_evaluations;
create policy "Students read own submission evaluations"
  on public.submission_evaluations for select
  using (
    public.is_active_student()
    and exists (
      select 1
      from public.submissions sub
      join public.students s on s.id = sub.student_id
      where sub.id = submission_evaluations.submission_id
        and s.profile_id = auth.uid()
    )
  );

-- 6. Private Storage bucket for student homework files (served via short-lived signed URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sahar-submissions',
  'sahar-submissions',
  false,
  5242880,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Admins manage sahar-submissions objects" on storage.objects;
create policy "Admins manage sahar-submissions objects"
  on storage.objects for all
  using (bucket_id = 'sahar-submissions' and public.is_admin())
  with check (bucket_id = 'sahar-submissions' and public.is_admin());

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
