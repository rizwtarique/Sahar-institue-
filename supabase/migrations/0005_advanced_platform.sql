-- SAHAR INSTITUTE — Migration 0005: Advanced Admissions CRM, Student Success Stories,
-- Follow-ups, Appointments, Prospectus, Faculty Videos, Site Settings & WhatsApp Automation
-- Additive, non-destructive, idempotent. Preserves all existing records and constraints.

-- 0. Ensure service_role has table/sequence access on public schema (fixes 42501 permission denied)
grant usage on schema public to service_role, anon, authenticated;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- 1. Extend public.enquiries into Admission CRM (preserves all existing rows)
alter table public.enquiries
  add column if not exists email text not null default '',
  add column if not exists enquiry_source text not null default 'website',
  add column if not exists assigned_counsellor text not null default '',
  add column if not exists next_followup_date date,
  add column if not exists admission_status text not null default 'open',
  add column if not exists whatsapp_opt_in boolean not null default true,
  add column if not exists whatsapp_opt_out boolean not null default false,
  add column if not exists is_test_or_archived boolean not null default false;

-- Widen enquiry status constraint safely to support full CRM pipeline
alter table public.enquiries drop constraint if exists enquiries_status_check;
alter table public.enquiries
  add constraint enquiries_status_check
  check (status in ('new', 'contacted', 'interested', 'counselling', 'followup_required', 'admitted', 'not_interested', 'closed'));

create index if not exists idx_enquiries_program_created on public.enquiries(program, created_at desc);
create index if not exists idx_enquiries_next_followup on public.enquiries(next_followup_date) where is_test_or_archived = false;
create index if not exists idx_enquiries_counsellor on public.enquiries(assigned_counsellor);

-- 2. Extend public.faculty with safe video profile metadata
alter table public.faculty
  add column if not exists video_url text,
  add column if not exists video_thumbnail_url text,
  add column if not exists video_description text not null default '',
  add column if not exists video_published boolean not null default false;

-- 3. Student Success Stories with Verification Workflow & Granular Consent
create table if not exists public.success_stories (
  id uuid primary key default gen_random_uuid(),
  student_name text not null,
  exam_type text not null check (exam_type in ('JEE', 'NEET', 'OTHER')),
  academic_year integer not null check (academic_year >= 2000 and academic_year <= 2100),
  rank_text text not null default '',
  percentile text not null default '',
  institute_selection text not null default '',
  achievement_title text not null,
  description text not null default '',
  image_url text,
  image_thumb_url text,
  image_blur text,
  video_url text,
  verification_status text not null default 'draft'
    check (verification_status in ('draft', 'pending_verification', 'verified', 'published')),
  verification_evidence text not null default '',
  verified_at timestamptz,
  verified_by text,
  consent_name boolean not null default false,
  consent_photo boolean not null default false,
  consent_rank boolean not null default false,
  consent_video boolean not null default false,
  is_featured boolean not null default false,
  is_archived boolean not null default false,
  published boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint success_story_publish_requires_consent
    check (not published or (verification_status = 'published' and consent_name = true))
);

create index if not exists idx_success_stories_public
  on public.success_stories(published, is_archived, exam_type, academic_year desc, display_order asc);

alter table public.success_stories enable row level security;
drop policy if exists "Public reads published consented success stories" on public.success_stories;
create policy "Public reads published consented success stories"
  on public.success_stories for select
  using (
    (published = true and verification_status = 'published' and is_archived = false and consent_name = true)
    or public.is_admin()
  );
drop policy if exists "Only admins manage success stories" on public.success_stories;
create policy "Only admins manage success stories"
  on public.success_stories for all
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Enquiry Follow-ups
create table if not exists public.enquiry_followups (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  assigned_to text not null default '',
  followup_date date not null,
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  reminder_template text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_enquiry_followups_due on public.enquiry_followups(status, followup_date asc);
create index if not exists idx_enquiry_followups_enquiry on public.enquiry_followups(enquiry_id);

alter table public.enquiry_followups enable row level security;
drop policy if exists "Only admins manage enquiry followups" on public.enquiry_followups;
create policy "Only admins manage enquiry followups"
  on public.enquiry_followups for all
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Counselling Appointments
create table if not exists public.counselling_appointments (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid references public.enquiries(id) on delete set null,
  student_name text not null,
  phone text not null,
  program text not null default 'JEE' check (program in ('JEE', 'NEET', 'OTHER')),
  appointment_date date not null,
  appointment_time text not null,
  counsellor text not null default '',
  status text not null default 'scheduled'
    check (status in ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show')),
  notes text not null default '',
  reminder_scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_appointments_date on public.counselling_appointments(appointment_date asc, status);

alter table public.counselling_appointments enable row level security;
drop policy if exists "Only admins manage counselling appointments" on public.counselling_appointments;
create policy "Only admins manage counselling appointments"
  on public.counselling_appointments for all
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Communication Logs (WhatsApp Business API & reminders with idempotency)
create table if not exists public.communication_logs (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid references public.enquiries(id) on delete set null,
  recipient_phone text not null default '',
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'email', 'phone')),
  message_type text not null,
  template_name text not null default '',
  payload_summary text not null default '',
  provider text not null default 'meta_whatsapp_cloud',
  provider_message_id text,
  delivery_status text not null default 'queued'
    check (delivery_status in ('queued', 'scheduled', 'sent', 'delivered', 'read', 'failed', 'disabled', 'opted_out', 'skipped')),
  error_message text not null default '',
  attempts integer not null default 0,
  idempotency_key text unique,
  scheduled_for timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comm_logs_enquiry on public.communication_logs(enquiry_id, created_at desc);
create index if not exists idx_comm_logs_status on public.communication_logs(delivery_status, created_at desc);
create index if not exists idx_comm_logs_provider_msg on public.communication_logs(provider_message_id);

alter table public.communication_logs enable row level security;
drop policy if exists "Only admins manage communication logs" on public.communication_logs;
create policy "Only admins manage communication logs"
  on public.communication_logs for all
  using (public.is_admin())
  with check (public.is_admin());

-- 7. Downloadable Prospectuses (PDF)
create table if not exists public.prospectuses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  academic_year text not null,
  description text not null default '',
  file_url text not null,
  file_path text not null default '',
  file_size_bytes bigint not null default 0,
  published boolean not null default false,
  is_archived boolean not null default false,
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_prospectuses_public on public.prospectuses(published, is_archived, uploaded_at desc);

alter table public.prospectuses enable row level security;
drop policy if exists "Public reads published prospectuses" on public.prospectuses;
create policy "Public reads published prospectuses"
  on public.prospectuses for select
  using ((published = true and is_archived = false) or public.is_admin());
drop policy if exists "Only admins manage prospectuses" on public.prospectuses;
create policy "Only admins manage prospectuses"
  on public.prospectuses for all
  using (public.is_admin())
  with check (public.is_admin());

-- 8. Website Settings (single configuration record)
create table if not exists public.site_settings (
  id text primary key default 'default',
  google_reviews_url text not null default '',
  google_reviews_visible boolean not null default true,
  google_reviews_hidden_ids text[] not null default '{}',
  whatsapp_auto_ack_enabled boolean not null default true,
  whatsapp_default_template text not null default 'enquiry_acknowledgement',
  counsellors text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
drop policy if exists "Only admins manage site settings" on public.site_settings;
create policy "Only admins manage site settings"
  on public.site_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- 9. Supabase Storage bucket for downloadable PDF prospectuses
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sahar-prospectus',
  'sahar-prospectus',
  false,
  20971520,
  array['application/pdf']
)
on conflict (id) do update set
  file_size_limit = 20971520,
  allowed_mime_types = array['application/pdf'];

drop policy if exists "Only admins read sahar-prospectus" on storage.objects;
create policy "Only admins read sahar-prospectus"
  on storage.objects for select
  using (bucket_id = 'sahar-prospectus' and public.is_admin());

drop policy if exists "Only admins write sahar-prospectus" on storage.objects;
create policy "Only admins write sahar-prospectus"
  on storage.objects for insert
  with check (bucket_id = 'sahar-prospectus' and public.is_admin());

drop policy if exists "Only admins update sahar-prospectus" on storage.objects;
create policy "Only admins update sahar-prospectus"
  on storage.objects for update
  using (bucket_id = 'sahar-prospectus' and public.is_admin())
  with check (bucket_id = 'sahar-prospectus' and public.is_admin());

drop policy if exists "Only admins delete sahar-prospectus" on storage.objects;
create policy "Only admins delete sahar-prospectus"
  on storage.objects for delete
  using (bucket_id = 'sahar-prospectus' and public.is_admin());

-- Final grant sweep for newly created tables
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
