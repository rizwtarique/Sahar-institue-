-- SAHAR INSTITUTE — Migration 0013: Phase 8 Official Result Approvals & QR Report Cards
-- Additive, idempotent, non-destructive migration. Apply after 0001–0012.

-- 1. Official Result Approvals & Finalization Records (Admin-only)
create table if not exists public.result_approvals (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null unique references public.examinations(id) on delete cascade,
  status text not null default 'approved'
    check (status in ('approved', 'finalized', 'returned')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz not null default now(),
  finalized_by uuid references public.profiles(id) on delete set null,
  finalized_at timestamptz,
  publish_ranks boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_result_approvals_status
  on public.result_approvals(status, finalized_at desc);

-- 2. Issued QR-Verifiable Report Cards (Versioned & Revocable)
create table if not exists public.report_cards (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  examination_id uuid not null references public.examinations(id) on delete cascade,
  result_approval_id uuid references public.result_approvals(id) on delete set null,
  verification_token_hash text not null unique,
  version integer not null default 1 check (version >= 1),
  status text not null default 'active'
    check (status in ('active', 'revoked')),
  pdf_storage_path text not null default '',
  pdf_sha256 text not null default '',
  snapshot_payload jsonb not null default '{}'::jsonb,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default now(),
  revoked_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_report_cards_student_exam_version unique (student_id, examination_id, version)
);

create index if not exists idx_report_cards_student_status
  on public.report_cards(student_id, status, issued_at desc);

create index if not exists idx_report_cards_exam_version
  on public.report_cards(examination_id, version desc);

create unique index if not exists idx_report_cards_token_hash
  on public.report_cards(verification_token_hash);

-- 3. Updated-at triggers
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_result_approvals_updated_at on public.result_approvals;
    create trigger trg_result_approvals_updated_at
      before update on public.result_approvals
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_report_cards_updated_at on public.report_cards;
    create trigger trg_report_cards_updated_at
      before update on public.report_cards
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 4. Enable Row-Level Security
alter table public.result_approvals enable row level security;
alter table public.report_cards enable row level security;

-- Result Approvals RLS (Admin-only write; Faculty & Batch Students read finalized status)
drop policy if exists "Admins manage result_approvals" on public.result_approvals;
create policy "Admins manage result_approvals"
  on public.result_approvals for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Faculty read assigned result_approvals" on public.result_approvals;
create policy "Faculty read assigned result_approvals"
  on public.result_approvals for select
  using (
    public.is_active_faculty()
    and exists (
      select 1 from public.examinations e
      where e.id = result_approvals.examination_id
        and (
          e.faculty_id = public.current_faculty_id()
          or public.is_faculty_assigned_batch(e.batch_id)
        )
    )
  );

drop policy if exists "Students read finalized result_approvals" on public.result_approvals;
create policy "Students read finalized result_approvals"
  on public.result_approvals for select
  using (
    public.is_active_student()
    and status = 'finalized'
    and exists (
      select 1 from public.examinations e
      where e.id = result_approvals.examination_id
        and public.is_student_in_batch(e.batch_id)
    )
  );

-- Report Cards RLS (Admin full control; Students read ONLY own; NO direct anon SELECT for token-hash safety)
drop policy if exists "Admins manage report_cards" on public.report_cards;
create policy "Admins manage report_cards"
  on public.report_cards for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Students read own report_cards" on public.report_cards;
create policy "Students read own report_cards"
  on public.report_cards for select
  using (
    public.is_active_student()
    and student_id = public.current_student_id()
  );

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
