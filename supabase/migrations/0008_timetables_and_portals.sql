-- SAHAR INSTITUTE — Migration 0008: Phase 3 Timetables & Batch-Scoped Notices
-- Additive, idempotent, non-destructive migration. Apply after 0001–0007.

-- 1. Classroom Sessions / Weekly Timetable (1 = Monday .. 7 = Sunday)
create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  faculty_id uuid not null references public.faculty(id) on delete cascade,
  classroom_id uuid references public.classrooms(id) on delete set null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  start_time time not null,
  end_time time not null,
  topic_note text not null default '',
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_sessions_time_order check (end_time > start_time)
);

create index if not exists idx_class_sessions_batch_day on public.class_sessions(batch_id, day_of_week, start_time);
create index if not exists idx_class_sessions_faculty_day on public.class_sessions(faculty_id, day_of_week, start_time);
create index if not exists idx_class_sessions_room_day on public.class_sessions(classroom_id, day_of_week, start_time);

-- 2. Extend public.notices with optional batch_id scoping & priority (preserves all public & admin notices)
alter table public.notices
  add column if not exists batch_id uuid references public.batches(id) on delete cascade,
  add column if not exists priority text not null default 'normal',
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'notices_priority_check'
  ) then
    alter table public.notices
      add constraint notices_priority_check check (priority in ('normal', 'important', 'urgent'));
  end if;
end $$;

create index if not exists idx_notices_batch_published on public.notices(batch_id, is_published, published_at desc);

-- 3. Updated-at triggers
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_class_sessions_updated_at on public.class_sessions;
    create trigger trg_class_sessions_updated_at
      before update on public.class_sessions
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_notices_updated_at on public.notices;
    create trigger trg_notices_updated_at
      before update on public.notices
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 4. RLS for class_sessions and updated batch-scoped notices policy
alter table public.class_sessions enable row level security;

drop policy if exists "Class sessions scoped read" on public.class_sessions;
create policy "Class sessions scoped read"
  on public.class_sessions for select
  using (
    public.is_admin()
    or (
      is_active = true
      and (
        faculty_id = public.current_faculty_id()
        or public.is_faculty_assigned_batch(batch_id)
        or public.is_student_in_batch(batch_id)
      )
    )
  );

drop policy if exists "Admins manage class_sessions" on public.class_sessions;
create policy "Admins manage class_sessions"
  on public.class_sessions for all
  using (public.is_admin())
  with check (public.is_admin());

-- Preserve public all-audience general notices while enabling private batch-scoped portal notices
drop policy if exists "Public reads all-audience notices" on public.notices;
create policy "Public reads all-audience notices"
  on public.notices for select
  using (
    public.is_admin()
    or (is_published = true and audience = 'all' and batch_id is null)
    or (
      is_published = true
      and public.is_active_student()
      and (
        (audience in ('all', 'students') and batch_id is null)
        or (batch_id is not null and public.is_student_in_batch(batch_id))
      )
    )
    or (
      is_published = true
      and public.is_active_faculty()
      and (
        (audience in ('all', 'faculty') and batch_id is null)
        or (batch_id is not null and public.is_faculty_assigned_batch(batch_id))
      )
    )
  );

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
