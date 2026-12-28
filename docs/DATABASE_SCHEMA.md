# SAHAR INSTITUTE — Database Schema & Migration Plan

## 1. Existing Migrations (Verified Implemented)

| Migration | Status | Summary of Existing Tables & Changes |
| --- | --- | --- |
| `0001_initial_schema.sql` | Baseline | `profiles`, `courses`, `batches`, `enquiries`, `students`, `attendance`, `tests`, `test_results`, `assignments`, `assignment_submissions`, `faculty`, `public_results`, `notices` + RLS + `is_admin()`. |
| `0002_hardening_and_audit.sql` | Applied | Pinned `is_admin()` `search_path`, added `audit_logs`, `fee_records`, `set_updated_at()` triggers, performance indexes, stricter RLS. |
| `0003_admin_rbac.sql` | Applied | Hardened `is_admin()` (`profiles.role` or `app_metadata.role`), added `handle_new_auth_user()` auth trigger, role-escalation protection on `profiles`. |
| `0004_cms_media_upgrade.sql` | Applied | Extended `faculty` & `public_results` for WebP thumbnails/blur placeholders/ordering/archiving; created `sahar-media` Storage bucket & RLS. |
| `0005_advanced_platform.sql` | Applied | Extended `enquiries` & `faculty` (`video_url`, etc.); added `success_stories`, `enquiry_followups`, `counselling_appointments`, `communication_logs`, `prospectuses`, `site_settings`, `sahar-prospectus` bucket; granted `service_role` privileges. |

---

## 2. Schema Reconciliation (Blueprint vs. Existing Tables)

Instead of duplicating tables, additive migrations **`0006`+** will reconcile and extend existing entities:

| Existing Entity (`0001`–`0005`) | Planned Additive Evolution (`0006`+) |
| --- | --- |
| `public.profiles` (`id`, `full_name`, `phone`, `role`, timestamps) | Add `email text`, `is_active boolean default true`, `must_change_password boolean default false`. Update `handle_new_auth_user()` to honor server-assigned `app_metadata.role in ('admin','faculty','student')`. |
| `public.students` (`id`, `profile_id`, `batch_id`, `admission_number`, `enrollment_status`) | Add `course_id`, `admission_date`, `guardian_name`, `current_class`. Keep `admission_number` synced as registration ID; support normalized `batch_students` join table. |
| `public.faculty` (`id`, `profile_id nullable`, `display_name`, `subject`, CMS fields, video fields) | Keep all public CMS columns intact; add `faculty_code text unique`, `is_portal_active boolean default false`, `updated_at`. Link portal accounts via `profile_id`. |
| `public.courses` & `public.batches` | Keep `slug`, `program`, `target_class`, `subjects[]`, `is_published`. Add `academic_sessions`, `subjects` (normalized table), `classrooms`, `class_sessions`, `batch_students`, `faculty_assignments`, and `batches.session_id` + `batches.status`. |
| `public.attendance` (`student_id`, `class_date`, `subject`, `status`) | Add `class_session_id` (nullable for legacy compatibility), `marked_at`, widen `status` to allow `present`, `absent`, `late`, `excused`, add unique constraint `(student_id, class_session_id)` when session-linked, and create `attendance_corrections`. |
| `public.assignments` & `assignment_submissions` | Extend `assignments` (`batch_id`, `subject_id`, `created_by`, `drive_url`) and `assignment_submissions` (`submission_url`, `storage_path`, `updated_at`); add `submission_evaluations`. |
| `public.tests` & `public.test_results` | Evolve/supplement cleanly into `examinations`, `exam_templates` (per-batch CBT presets), `exam_subjects`, `exam_questions`, `exam_attempts`, `exam_answers`, `student_marks`, `result_approvals`, and `report_cards`. |
| `public.fee_records` | Preserve legacy rows while introducing normalized `fee_structures`, `student_fee_accounts`, `fee_installments`, and `fee_payments` (append-only / audited adjustments). |
| `public.notices` | Preserve `notices` (`audience in ('all','students','faculty')`, `is_published`); add optional `batch_id` scoping for batch announcements. |

---

## 3. New Tables Added Across Phases 1–10

- **Phase 1–2 (Identity & Academics):** `admin_users`, `academic_sessions`, `subjects`, `batch_students`, `faculty_assignments`, `classrooms`, `class_sessions`.
- **Phase 4 (Attendance Corrections):** `attendance_corrections` (`attendance_id`, `old_status`, `new_status`, `reason`, `changed_by`, `created_at`).
- **Phase 5 (Materials):** `study_materials` (`title`, `description`, `drive_url`, `material_type`, `batch_id`, `subject_id`, `faculty_id`, `is_published`).
- **Phase 6 (Evaluations):** `submission_evaluations` (`submission_id`, `marks`, `feedback`, `evaluated_by`, `evaluated_at`).
- **Phase 7 (Exams & Online CBT):**
  - `exam_templates` (`id`, `batch_id`, `course_id`, `name`, `default_duration_minutes`, `default_marks_per_question`, `default_negative_marks`, `sections jsonb`, `instructions`, `is_default`, `created_by`).
  - `examinations` (`id`, `name`, `exam_type` `online|offline`, `template_id`, `batch_id`, `session_id`, `exam_date`, `starts_at`, `ends_at`, `duration_minutes`, `total_marks`, `status`, `created_by`).
  - `exam_subjects` (`id`, `examination_id`, `subject_id`, `max_marks`).
  - `exam_questions` (`id`, `examination_id`, `subject_id`, `question_order`, `question_text`, `question_image_url`, `options jsonb` — arbitrary number of `{id, label, text}`, `correct_option_ids jsonb`, `marks numeric`, `negative_marks numeric`, `created_by`). *(Note: `correct_option_ids` is strictly stripped from student API responses during active exams and protected by RLS).*
  - `exam_attempts` (`id`, `examination_id`, `student_id`, `started_at`, `expires_at`, `submitted_at`, `status` `in_progress|submitted|expired`, `auto_score numeric`, unique `(examination_id, student_id)`).
  - `exam_answers` (`id`, `attempt_id`, `question_id`, `selected_option_ids jsonb`, `is_correct boolean`, `marks_awarded numeric`, `updated_at`, unique `(attempt_id, question_id)`).
  - `student_marks` (`id`, `examination_id`, `exam_subject_id`, `student_id`, `obtained_marks`, `entered_by`, `status` `draft|submitted|approved|returned`, unique `(exam_subject_id, student_id)`).
- **Phase 8 (Approvals & QR Report Cards):** `result_approvals`, `report_cards` (`student_id`, `examination_id`, `verification_token_hash`, `pdf_sha256`, `version`, `status` `active|revoked`, `issued_at`, `issued_by`).
- **Phase 9 (Fees & Settings):** `fee_structures`, `student_fee_accounts`, `fee_installments`, `fee_payments`, `institute_settings`.

---

## 4. Migration Rules

1. Every migration (`0006+`) must be **idempotent and non-destructive** (`create table if not exists`, `add column if not exists`).
2. Never `DROP` or truncate populated production tables.
3. Re-grant `service_role` privileges after creating new tables to prevent `42501 permission denied`.
4. Always test migrations in a **non-production Supabase project** before production rollout.
