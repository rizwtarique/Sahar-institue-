-- SAHAR INSTITUTE — Migration 0014: Phase 9 Fee Structures, Installments & Append-Only Ledger
-- Additive, idempotent, non-destructive migration. Apply after 0001–0013.

-- 1. Course & Session Fee Structures
create table if not exists public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  academic_session_id uuid references public.academic_sessions(id) on delete set null,
  name text not null,
  total_amount numeric(10,2) not null check (total_amount > 0 and total_amount <= 5000000),
  installment_count integer not null default 1 check (installment_count >= 1 and installment_count <= 24),
  description text not null default '',
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fee_structures_course_session
  on public.fee_structures(course_id, academic_session_id, is_active);

-- 2. Student Fee Accounts (one ledger account per student)
create table if not exists public.student_fee_accounts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students(id) on delete cascade,
  fee_structure_id uuid references public.fee_structures(id) on delete set null,
  total_amount numeric(10,2) not null default 0 check (total_amount >= 0),
  discount_amount numeric(10,2) not null default 0 check (discount_amount >= 0),
  paid_amount numeric(10,2) not null default 0,
  due_amount numeric(10,2) not null default 0,
  notes text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_student_fee_accounts_student
  on public.student_fee_accounts(student_id);

-- 3. Student Fee Installments Schedule
create table if not exists public.fee_installments (
  id uuid primary key default gen_random_uuid(),
  fee_account_id uuid not null references public.student_fee_accounts(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  installment_number integer not null default 1 check (installment_number >= 1),
  title text not null,
  amount numeric(10,2) not null check (amount > 0),
  paid_amount numeric(10,2) not null default 0 check (paid_amount >= 0),
  due_date date not null,
  status text not null default 'pending'
    check (status in ('pending', 'partial', 'paid', 'overdue')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_fee_installments_account_num unique (fee_account_id, installment_number)
);

create index if not exists idx_fee_installments_student_due
  on public.fee_installments(student_id, due_date asc);

-- 4. Append-Only Payment & Audited Adjustment Ledger (Never silently overwrite payments)
create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  fee_account_id uuid not null references public.student_fee_accounts(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  installment_id uuid references public.fee_installments(id) on delete set null,
  entry_type text not null default 'payment'
    check (entry_type in ('payment', 'adjustment', 'refund')),
  amount numeric(10,2) not null check (amount <> 0),
  payment_date date not null default current_date,
  payment_method text not null default 'upi'
    check (payment_method in ('cash', 'upi', 'bank_transfer', 'cheque', 'card', 'adjustment')),
  receipt_number text not null unique,
  reference_note text not null default '',
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_fee_payments_student_date
  on public.fee_payments(student_id, payment_date desc, created_at desc);

create index if not exists idx_fee_payments_account
  on public.fee_payments(fee_account_id, created_at desc);

-- 5. Updated-at triggers
do $$
begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at') then
    drop trigger if exists trg_fee_structures_updated_at on public.fee_structures;
    create trigger trg_fee_structures_updated_at
      before update on public.fee_structures
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_student_fee_accounts_updated_at on public.student_fee_accounts;
    create trigger trg_student_fee_accounts_updated_at
      before update on public.student_fee_accounts
      for each row execute function public.set_updated_at();

    drop trigger if exists trg_fee_installments_updated_at on public.fee_installments;
    create trigger trg_fee_installments_updated_at
      before update on public.fee_installments
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- 6. Enable Row-Level Security (Strict: Admin full; Student read-own; Faculty has NO access)
alter table public.fee_structures enable row level security;
alter table public.student_fee_accounts enable row level security;
alter table public.fee_installments enable row level security;
alter table public.fee_payments enable row level security;

drop policy if exists "Admins manage fee_structures" on public.fee_structures;
create policy "Admins manage fee_structures"
  on public.fee_structures for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Students read fee_structures" on public.fee_structures;
create policy "Students read fee_structures"
  on public.fee_structures for select
  using (public.is_active_student() and is_active = true);

drop policy if exists "Admins manage student_fee_accounts" on public.student_fee_accounts;
create policy "Admins manage student_fee_accounts"
  on public.student_fee_accounts for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Students read own student_fee_accounts" on public.student_fee_accounts;
create policy "Students read own student_fee_accounts"
  on public.student_fee_accounts for select
  using (
    public.is_active_student()
    and student_id = public.current_student_id()
  );

drop policy if exists "Admins manage fee_installments" on public.fee_installments;
create policy "Admins manage fee_installments"
  on public.fee_installments for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Students read own fee_installments" on public.fee_installments;
create policy "Students read own fee_installments"
  on public.fee_installments for select
  using (
    public.is_active_student()
    and student_id = public.current_student_id()
  );

drop policy if exists "Admins read and append fee_payments" on public.fee_payments;
create policy "Admins read fee_payments"
  on public.fee_payments for select
  using (public.is_admin());

create policy "Admins insert fee_payments"
  on public.fee_payments for insert
  with check (public.is_admin());

drop policy if exists "Students read own fee_payments" on public.fee_payments;
create policy "Students read own fee_payments"
  on public.fee_payments for select
  using (
    public.is_active_student()
    and student_id = public.current_student_id()
  );

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
