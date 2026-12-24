-- SAHAR INSTITUTE — Production Supabase PostgreSQL Schema
-- Apply in Supabase SQL Editor or via `supabase db push` before launching with Supabase.

create extension if not exists "pgcrypto";

-- 1. Profiles (linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role text not null default 'student' check (role in ('admin', 'faculty', 'student')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Courses & Batches
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  program text not null check (program in ('JEE', 'NEET', 'FOUNDATION')),
  target_class text not null,
  duration text,
  subjects text[] not null default '{}',
  description text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  name text not null,
  schedule text,
  start_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Admission Enquiries
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  student_name text not null,
  parent_name text,
  phone text not null,
  program text not null check (program in ('JEE', 'NEET', 'FOUNDATION')),
  current_class text,
  preferred_callback_time text,
  consent_to_contact boolean not null check (consent_to_contact = true),
  status text not null default 'new' check (status in ('new', 'contacted', 'counselling', 'admitted', 'closed')),
  source_page text,
  admin_notes text,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_enquiries_status on public.enquiries(status);
create index if not exists idx_enquiries_created_at on public.enquiries(created_at desc);

-- 4. Students, Attendance, Tests & Results
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique not null references public.profiles(id) on delete cascade,
  batch_id uuid references public.batches(id) on delete set null,
  admission_number text unique not null,
  enrollment_status text not null default 'active' check (enrollment_status in ('active', 'paused', 'completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_date date not null,
  status text not null check (status in ('present', 'absent', 'late')),
  subject text,
  marked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_student_date on public.attendance(student_id, class_date desc);

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  course_id uuid references public.courses(id) on delete set null,
  test_date date not null,
  maximum_marks numeric not null check (maximum_marks > 0),
  is_published boolean not null default false
);

create table if not exists public.test_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  marks_obtained numeric not null,
  subject_breakdown jsonb default '{}'::jsonb,
  remarks text,
  published_at timestamptz default now(),
  unique(test_id, student_id)
);

-- 5. Assignments & Submissions
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses(id) on delete set null,
  title text not null,
  subject text,
  description text,
  due_at timestamptz,
  attachment_path text,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  submission_path text,
  submitted_at timestamptz default now(),
  status text not null default 'submitted' check (status in ('pending', 'submitted', 'reviewed')),
  unique(assignment_id, student_id)
);

-- 6. Faculty, Public Results & Notices
create table if not exists public.faculty (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  display_name text not null,
  subject text not null,
  qualification text,
  experience_text text,
  photo_path text,
  bio text,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.public_results (
  id uuid primary key default gen_random_uuid(),
  student_display_name text not null,
  program text not null check (program in ('JEE', 'NEET')),
  exam_year integer not null,
  achievement text not null,
  rank_or_score text,
  photo_path text,
  permission_confirmed boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  constraint publish_requires_permission check (not is_published or permission_confirmed = true)
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null default 'all' check (audience in ('all', 'students', 'faculty')),
  published_at timestamptz,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.batches enable row level security;
alter table public.enquiries enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;
alter table public.tests enable row level security;
alter table public.test_results enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.faculty enable row level security;
alter table public.public_results enable row level security;
alter table public.notices enable row level security;

-- Helper function: role lookup without recursive bypass
create or replace function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Public read policies (published non-sensitive content only)
create policy "Public reads published courses" on public.courses for select using (is_published = true or public.is_admin());
create policy "Public reads active batches" on public.batches for select using (is_active = true or public.is_admin());
create policy "Public reads published faculty" on public.faculty for select using (is_published = true or public.is_admin());
create policy "Public reads verified published results" on public.public_results for select using ((is_published = true and permission_confirmed = true) or public.is_admin());
create policy "Public reads all-audience notices" on public.notices for select using ((is_published = true and audience = 'all') or public.is_admin());

-- Controlled enquiry submission (no anonymous reads)
create policy "Anyone can submit enquiry" on public.enquiries for insert with check (consent_to_contact = true);
create policy "Only admins read enquiries" on public.enquiries for select using (public.is_admin());
create policy "Only admins update enquiries" on public.enquiries for update using (public.is_admin());
create policy "Only admins delete enquiries" on public.enquiries for delete using (public.is_admin());

-- Strict student-own-record isolation
create policy "Users read own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "Users update own non-role profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
create policy "Student reads own record" on public.students for select using (profile_id = auth.uid() or public.is_admin());
create policy "Student reads own attendance" on public.attendance for select using (student_id in (select id from public.students where profile_id = auth.uid()) or public.is_admin());
create policy "Student reads own test results" on public.test_results for select using (student_id in (select id from public.students where profile_id = auth.uid()) or public.is_admin());
create policy "Student reads own submissions" on public.assignment_submissions for all using (student_id in (select id from public.students where profile_id = auth.uid()) or public.is_admin());
