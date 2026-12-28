-- SAHAR INSTITUTE — Migration 0012: Phase 7 Online CBT & Offline Examinations
-- Additive, idempotent, non-destructive migration. Apply after 0001–0011.

-- 1. Batch Exam Templates (reusable defaults per batch)
create table if not exists public.exam_templates (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  name text not null,
  description text not null default '',
  exam_type text not null default 'online'
    check (exam_type in ('online', 'offline')),
  default_duration_minutes integer not null default 60
    check (default_duration_minutes > 0 and default_duration_minutes <= 600),
  default_marks_per_question numeric(6,2) not null default 4
    check (default_marks_per_question > 0 and default_marks_per_question <= 100),
  default_negative_marks numeric(6,2) not null default 1
    check (default_negative_marks >= 0 and default_negative_marks <= 100),
  sections jsonb not null default '[]'::jsonb,
  instructions text not null default '',
  is_default boolean not null default false,
  faculty_id uuid references public.faculty(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_exam_templates_batch
  on public.exam_templates(batch_id, is_default desc, created_at desc);

-- 2. Examinations (Online CBT and Offline Classroom Tests)
create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  exam_type text not null default 'online'
    check (exam_type in ('online', 'offline')),
  template_id uuid references public.exam_templates(id) on delete set null,
  batch_id uuid not null references public.batches(id) on delete cascade,
  session_id uuid references public.academic_sessions(id) on delete set null,
  exam_date date not null default current_date,
  starts_at timestamptz,
  ends_at timestamptz,
  duration_minutes integer not null default 60
    check (duration_minutes > 0 and duration_minutes <= 600),
  total_marks numeric(7,2) not null default 100
    check (total_marks > 0 and total_marks <= 5000),
  passing_marks numeric(7,2) not null default 0
    check (passing_marks >= 0 and passing_marks <= 5000),
  instructions text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'live', 'completed', 'submitted_for_approval', 'approved', 'returned')),
  show_results_immediately boolean not null default true,
  faculty_id uuid references public.faculty(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_examinations_batch_status
  on public.examinations(batch_id, status, exam_date desc);

create index if not exists idx_examinations_faculty
  on public.examinations(faculty_id, created_at desc);

-- 3. Subject Max Marks Breakdown per Examination
create table if not exists public.exam_subjects (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  max_marks numeric(6,2) not null check (max_marks > 0 and max_marks <= 2000),
  created_at timestamptz not null default now(),
  constraint uq_exam_subjects_exam_subject unique (examination_id, subject_id)
);

create index if not exists idx_exam_subjects_exam
  on public.exam_subjects(examination_id);

-- 4. Online CBT Questions (flexible options & marks authored by Faculty/Admin)
create table if not exists public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  question_order integer not null default 1 check (question_order >= 1),
  question_type text not null default 'single_choice'
    check (question_type in ('single_choice', 'multiple_choice')),
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  correct_option_ids jsonb not null default '[]'::jsonb,
  marks numeric(6,2) not null default 4 check (marks > 0 and marks <= 100),
  negative_marks numeric(6,2) not null default 0 check (negative_marks >= 0 and negative_marks <= 100),
  explanation text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_exam_questions_exam_order
  on public.exam_questions(examination_id, question_order asc);

-- 5. Student Server-Timed CBT Attempts (one attempt per student per examination)
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'expired')),
  auto_score numeric(7,2) not null default 0,
  correct_count integer not null default 0,
  wrong_count integer not null default 0,
  unanswered_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_exam_attempts_exam_student unique (examination_id, student_id)
);

create index if not exists idx_exam_attempts_student
  on public.exam_attempts(student_id, started_at desc);

-- 6. Student Autosaved CBT Answers
create table if not exists public.exam_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.exam_questions(id) on delete cascade,
  selected_option_ids jsonb not null default '[]'::jsonb,
  is_marked_for_review boolean not null default false,
  is_correct boolean,
  marks_awarded numeric(6,2) not null default 0,
  updated_at timestamptz not null default now(),
  constraint uq_exam_answers_attempt_question unique (attempt_id, question_id)
);

create index if not exists idx_exam_answers_attempt
  on public.exam_answers(attempt_id);

-- 7. Subject-Wise Student Marks (Offline marks entry & CBT synced marks awaiting Admin approval)
create table if not exists public.student_marks (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  exam_subject_id uuid not null references public.exam_subjects(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  obtained_marks numeric(7,2) not null check (obtained_marks >= 0),
  remarks text not null default '',
  entered_by uuid references public.profiles(id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'approved', 'returned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_student_marks_subject_student unique (exam_subject_id, student_id)
);

create index if not exists idx_student_marks_exam
  on public.student_marks(examination_id, status);

create index if not exists idx_student_marks_student
  on public.student_marks(student_id, updated_at desc);

-- 8. Updated-at triggers
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_exam_templates_updated_at on public.exam_templates;
    create trigger trg_exam_templates_updated_at
      before update on public.exam_templates
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_examinations_updated_at on public.examinations;
    create trigger trg_examinations_updated_at
      before update on public.examinations
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_exam_questions_updated_at on public.exam_questions;
    create trigger trg_exam_questions_updated_at
      before update on public.exam_questions
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_exam_attempts_updated_at on public.exam_attempts;
    create trigger trg_exam_attempts_updated_at
      before update on public.exam_attempts
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_exam_answers_updated_at on public.exam_answers;
    create trigger trg_exam_answers_updated_at
      before update on public.exam_answers
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_student_marks_updated_at on public.student_marks;
    create trigger trg_student_marks_updated_at
      before update on public.student_marks
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 9. Enable Row-Level Security
alter table public.exam_templates enable row level security;
alter table public.examinations enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;
alter table public.student_marks enable row level security;

-- Exam Templates RLS
drop policy if exists "Admins manage exam_templates" on public.exam_templates;
create policy "Admins manage exam_templates"
  on public.exam_templates for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty manage assigned batch exam_templates" on public.exam_templates;
create policy "Faculty manage assigned batch exam_templates"
  on public.exam_templates for all
  using (
    public.is_active_faculty()
    and public.is_faculty_assigned_batch(batch_id)
  )
  with check (
    public.is_active_faculty()
    and public.is_faculty_assigned_batch(batch_id)
  );

-- Examinations RLS
drop policy if exists "Admins manage examinations" on public.examinations;
create policy "Admins manage examinations"
  on public.examinations for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned batch examinations" on public.examinations;
create policy "Faculty read assigned batch examinations"
  on public.examinations for select
  using (
    public.is_active_faculty()
    and (
      faculty_id = public.current_faculty_id()
      or public.is_faculty_assigned_batch(batch_id)
    )
  );

drop policy if exists "Faculty insert assigned batch examinations" on public.examinations;
create policy "Faculty insert assigned batch examinations"
  on public.examinations for insert
  with check (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
    and public.is_faculty_assigned_batch(batch_id)
    and status <> 'approved'
  );

drop policy if exists "Faculty update assigned batch examinations" on public.examinations;
create policy "Faculty update assigned batch examinations"
  on public.examinations for update
  using (
    public.is_active_faculty()
    and status <> 'approved'
    and (
      faculty_id = public.current_faculty_id()
      or public.is_faculty_assigned_batch(batch_id)
    )
  )
  with check (
    public.is_active_faculty()
    and public.is_faculty_assigned_batch(batch_id)
    and status <> 'approved'
  );

drop policy if exists "Faculty delete own draft examinations" on public.examinations;
create policy "Faculty delete own draft examinations"
  on public.examinations for delete
  using (
    public.is_active_faculty()
    and faculty_id = public.current_faculty_id()
    and status <> 'approved'
  );

drop policy if exists "Students read published batch examinations" on public.examinations;
create policy "Students read published batch examinations"
  on public.examinations for select
  using (
    status <> 'draft'
    and public.is_active_student()
    and public.is_student_in_batch(batch_id)
  );

-- Exam Subjects RLS
drop policy if exists "Admins manage exam_subjects" on public.exam_subjects;
create policy "Admins manage exam_subjects"
  on public.exam_subjects for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty manage assigned exam_subjects" on public.exam_subjects;
create policy "Faculty manage assigned exam_subjects"
  on public.exam_subjects for all
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = exam_subjects.examination_id
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  )
  with check (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = exam_subjects.examination_id
        and e.status <> 'approved'
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

drop policy if exists "Students read published exam_subjects" on public.exam_subjects;
create policy "Students read published exam_subjects"
  on public.exam_subjects for select
  using (
    public.is_active_student()
    and exists (
      select 1 from public.examinations e
      where e.id = exam_subjects.examination_id
        and e.status <> 'draft'
        and public.is_student_in_batch(e.batch_id)
    )
  );

-- Exam Questions RLS (STRICT: Never grant direct SELECT to students so correct_option_ids is never leaked)
drop policy if exists "Admins manage exam_questions" on public.exam_questions;
create policy "Admins manage exam_questions"
  on public.exam_questions for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty manage assigned exam_questions" on public.exam_questions;
create policy "Faculty manage assigned exam_questions"
  on public.exam_questions for all
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = exam_questions.examination_id
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  )
  with check (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = exam_questions.examination_id
        and e.status <> 'approved'
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

-- Exam Attempts RLS
drop policy if exists "Admins manage exam_attempts" on public.exam_attempts;
create policy "Admins manage exam_attempts"
  on public.exam_attempts for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned exam_attempts" on public.exam_attempts;
create policy "Faculty read assigned exam_attempts"
  on public.exam_attempts for select
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = exam_attempts.examination_id
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

drop policy if exists "Students read own exam_attempts" on public.exam_attempts;
create policy "Students read own exam_attempts"
  on public.exam_attempts for select
  using (
    public.is_active_student()
    and student_id = public.current_student_id()
  );

-- Exam Answers RLS
drop policy if exists "Admins manage exam_answers" on public.exam_answers;
create policy "Admins manage exam_answers"
  on public.exam_answers for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned exam_answers" on public.exam_answers;
create policy "Faculty read assigned exam_answers"
  on public.exam_answers for select
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.exam_attempts att
      join public.examinations e on e.id = att.examination_id
      where att.id = exam_answers.attempt_id
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

drop policy if exists "Students read own exam_answers" on public.exam_answers;
create policy "Students read own exam_answers"
  on public.exam_answers for select
  using (
    public.is_active_student()
    and exists (
      select 1 from public.exam_attempts att
      where att.id = exam_answers.attempt_id
        and att.student_id = public.current_student_id()
    )
  );

-- Student Marks RLS (Faculty enters draft/submitted; only Admin can approve)
drop policy if exists "Admins manage student_marks" on public.student_marks;
create policy "Admins manage student_marks"
  on public.student_marks for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned student_marks" on public.student_marks;
create policy "Faculty read assigned student_marks"
  on public.student_marks for select
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = student_marks.examination_id
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

drop policy if exists "Faculty insert draft or submitted marks" on public.student_marks;
create policy "Faculty insert draft or submitted marks"
  on public.student_marks for insert
  with check (
    public.is_active_faculty()
    and status in ('draft', 'submitted')
    and exists (
      select 1 from public.examinations e
      where e.id = student_marks.examination_id
        and e.status <> 'approved'
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

drop policy if exists "Faculty update non-approved student_marks" on public.student_marks;
create policy "Faculty update non-approved student_marks"
  on public.student_marks for update
  using (
    public.is_active_faculty()
    and status <> 'approved'
    and exists (
      select 1 from public.examinations e
      where e.id = student_marks.examination_id
        and e.status <> 'approved'
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  )
  with check (
    public.is_active_faculty()
    and status in ('draft', 'submitted')
  );

drop policy if exists "Students read own student_marks" on public.student_marks;
create policy "Students read own student_marks"
  on public.student_marks for select
  using (
    public.is_active_student()
    and student_id = public.current_student_id()
    and status = 'approved'
  );

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
