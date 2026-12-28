-- SAHAR INSTITUTE — Migration 0006: Multi-Role Portal Authentication, Provisioning & Hardened RLS
-- Additive, idempotent, non-destructive migration. Apply after 0001–0005.

-- 1. Extend public.profiles with email, activation status, and forced first-login password reset
alter table public.profiles
  add column if not exists email text,
  add column if not exists is_active boolean not null default true,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists last_login_at timestamptz;

create index if not exists idx_profiles_role_active on public.profiles(role, is_active);
create index if not exists idx_profiles_email on public.profiles(lower(email));

-- 2. Admin role directory (tracks staff vs super admins linked to profiles)
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique not null references public.profiles(id) on delete cascade,
  admin_role text not null default 'super_admin' check (admin_role in ('super_admin', 'staff_admin')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

-- 3. Extend public.students with admission metadata (preserves all existing rows)
alter table public.students
  add column if not exists course_id uuid references public.courses(id) on delete set null,
  add column if not exists admission_date date not null default current_date,
  add column if not exists guardian_name text not null default '',
  add column if not exists current_class text not null default '',
  add column if not exists program text not null default 'JEE';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'students_program_check'
  ) then
    alter table public.students
      add constraint students_program_check check (program in ('JEE', 'NEET', 'FOUNDATION'));
  end if;
end $$;

-- 4. Extend public.faculty for Portal Login linkage without disturbing public CMS profiles
alter table public.faculty
  add column if not exists faculty_code text,
  add column if not exists is_portal_active boolean not null default false;

create unique index if not exists idx_faculty_code_unique
  on public.faculty(faculty_code)
  where faculty_code is not null;

create unique index if not exists idx_faculty_profile_unique
  on public.faculty(profile_id)
  where profile_id is not null;

-- 5. Hardened helper functions (SECURITY DEFINER with explicit search_path)
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  )
  or (
    coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
    and not exists (
      select 1 from public.profiles
      where id = auth.uid() and is_active = false
    )
  );
$$;

create or replace function public.is_active_faculty()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'faculty' and is_active = true
  );
$$;

create or replace function public.is_active_student()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'student' and is_active = true
  );
$$;

-- 6. Update handle_new_auth_user trigger to respect server-controlled app_metadata.role
-- Public self-signups (without server app_metadata.role) ALWAYS default strictly to 'student'.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_role text;
  assigned_role text;
  force_reset boolean;
begin
  raw_role := coalesce(new.raw_app_meta_data ->> 'role', '');
  assigned_role := case
    when raw_role = 'admin' then 'admin'
    when raw_role = 'faculty' then 'faculty'
    else 'student'
  end;

  force_reset := coalesce((new.raw_app_meta_data ->> 'must_change_password')::boolean, false);

  insert into public.profiles (id, full_name, email, phone, role, is_active, must_change_password)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'User'), '@', 1)),
    nullif(trim(lower(coalesce(new.email, ''))), ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'phone', '')), ''),
    assigned_role,
    true,
    force_reset
  )
  on conflict (id) do update set
    email = coalesce(excluded.email, public.profiles.email),
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 7. Strengthen RLS on profiles, admin_users, students, and faculty
drop policy if exists "Only admins manage admin_users" on public.admin_users;
create policy "Only admins manage admin_users"
  on public.admin_users for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Users update own non-role profile" on public.profiles;
create policy "Users update own non-role profile"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      id = auth.uid()
      and role = (select role from public.profiles where id = auth.uid())
      and is_active = (select is_active from public.profiles where id = auth.uid())
    )
  );

drop policy if exists "Student reads own record" on public.students;
create policy "Student reads own record"
  on public.students for select
  using ((profile_id = auth.uid() and public.is_active_student()) or public.is_admin());

drop policy if exists "Only admins manage students" on public.students;
create policy "Only admins manage students"
  on public.students for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Public reads published faculty" on public.faculty;
create policy "Public reads published faculty"
  on public.faculty for select
  using (
    (is_published = true and is_archived = false)
    or (profile_id = auth.uid() and public.is_active_faculty())
    or public.is_admin()
  );

-- 8. Widen audit_logs actor_role check so faculty & student auth/security events can be logged cleanly
alter table public.audit_logs drop constraint if exists audit_logs_actor_role_check;
alter table public.audit_logs
  add constraint audit_logs_actor_role_check
  check (actor_role in ('admin', 'faculty', 'student', 'system'));

-- 9. Ensure service_role maintains full privileges on new/updated tables
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
