-- SAHAR INSTITUTE — Migration 0002: Security Hardening, Audit Logs, Fee Records & Indexes
-- Additive, non-destructive migration. Apply after 0001_initial_schema.sql.

-- 1. Harden SECURITY DEFINER helper with explicit search_path
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- 2. Reusable updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

drop trigger if exists trg_enquiries_updated_at on public.enquiries;
create trigger trg_enquiries_updated_at
  before update on public.enquiries
  for each row execute function public.set_updated_at();

-- 3. Audit Logs (administrative actions, never readable by anonymous users)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text not null default 'admin' check (actor_role in ('admin', 'system')),
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);

alter table public.audit_logs enable row level security;

drop policy if exists "Only admins read audit logs" on public.audit_logs;
create policy "Only admins read audit logs"
  on public.audit_logs for select
  using (public.is_admin());

drop policy if exists "Only admins insert audit logs" on public.audit_logs;
create policy "Only admins insert audit logs"
  on public.audit_logs for insert
  with check (public.is_admin());

-- 4. Fee Records (private financial table with strict RLS)
create table if not exists public.fee_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  label text not null,
  amount_inr numeric not null check (amount_inr >= 0),
  due_date date,
  paid_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'paid', 'waived')),
  created_at timestamptz not null default now()
);

create index if not exists idx_fee_records_student on public.fee_records(student_id, due_date);
alter table public.fee_records enable row level security;

drop policy if exists "Student reads own fee records" on public.fee_records;
create policy "Student reads own fee records"
  on public.fee_records for select
  using (
    student_id in (select id from public.students where profile_id = auth.uid())
    or public.is_admin()
  );

drop policy if exists "Only admins manage fee records" on public.fee_records;
create policy "Only admins manage fee records"
  on public.fee_records for all
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Performance indexes for public queries
create index if not exists idx_courses_program_pub on public.courses(program, is_published);
create index if not exists idx_faculty_published on public.faculty(is_published, created_at desc);
create index if not exists idx_public_results_pub_perm on public.public_results(program, is_published, permission_confirmed);
create index if not exists idx_notices_pub_audience on public.notices(audience, is_published, published_at desc);

-- 6. Strengthen enquiry insert policy & add explicit admin write policies
drop policy if exists "Anyone can submit enquiry" on public.enquiries;
create policy "Anyone can submit enquiry"
  on public.enquiries for insert
  with check (
    consent_to_contact = true
    and status = 'new'
    and length(trim(student_name)) >= 2
    and length(trim(phone)) >= 10
  );

drop policy if exists "Only admins manage courses" on public.courses;
create policy "Only admins manage courses"
  on public.courses for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admins manage faculty" on public.faculty;
create policy "Only admins manage faculty"
  on public.faculty for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admins manage public results" on public.public_results;
create policy "Only admins manage public results"
  on public.public_results for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admins manage notices" on public.notices;
create policy "Only admins manage notices"
  on public.notices for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Student reads own submissions" on public.assignment_submissions;
drop policy if exists "Students read own submissions" on public.assignment_submissions;
create policy "Students read own submissions"
  on public.assignment_submissions for select
  using (
    student_id in (select id from public.students where profile_id = auth.uid())
    or public.is_admin()
  );

drop policy if exists "Students insert own submissions" on public.assignment_submissions;
create policy "Students insert own submissions"
  on public.assignment_submissions for insert
  with check (
    student_id in (select id from public.students where profile_id = auth.uid())
    and status = 'submitted'
  );

drop policy if exists "Only admins update submissions" on public.assignment_submissions;
create policy "Only admins update submissions"
  on public.assignment_submissions for update
  using (public.is_admin())
  with check (public.is_admin());
