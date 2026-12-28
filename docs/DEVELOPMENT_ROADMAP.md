# SAHAR INSTITUTE — Development Roadmap & Living Progress Tracker

## Completed Prior to IMS Expansion
- [x] **Public Website (`/` – `/contact`, `/courses/*`, `/faculty`, `/results`, `/success-stories`, `/admissions`, `/gallery`)**
- [x] **Admin Console CMS & CRM** (`enquiries` Call + Mark Done, `appointments`, `success_stories`, `faculty`, `faculty_videos`, `results`, `notices`, `courses`, `prospectus`, live Google Reviews, `analytics`, `settings`, `audit_logs`)
- [x] **Security Hardening:** CAPTCHA, per-route rate limiting (`lib/security.ts`), HMAC/Supabase Admin auth (`lib/serverAuth.ts`), CSRF protection, Sharp WebP optimization, SSRF-safe media URL import
- [x] **Migrations `0001`–`0005`** + Express/Vercel parity fixes + 33 passing unit tests + Playwright E2E verification

---

## IMS Expansion Roadmap (Phases 0–10)

| Phase | Scope | Priority | Status | Migration | Test / QA Gate |
| --- | --- | --- | --- | --- | --- |
| **0** | Repository/DB/Vercel audit, conflict resolution & `docs/*` baseline | Critical | **Done** | None (read-only audit) | `npm test` (33/33), `npm run lint`, `npm run build` |
| **1** | Auth, Roles (`admin`, `faculty`, `student`), `/admin/login` (Admin\|Faculty), `/faculty/login`, `/student/login`, Admin account provisioning, forced password change & RLS | Critical | **Done** | `0006_auth_profiles_rbac.sql` (created; apply in Supabase SQL editor) | `npm test` (40/40), Vercel esbuild bundle, `tsc --noEmit`, Playwright UI & 401/400 API checks |
| **2** | Academic core (`academic_sessions`, normalized `subjects`, `batches`, `batch_students`, `faculty_assignments`, `classrooms`) | Critical | **Done** | `0007_academics_core.sql` (created; apply in Supabase SQL editor) | `npm test` (46/46), Vercel esbuild bundle, Admin Academics CRUD + `/courses` & `/faculty` regression check |
| **3** | Student & Faculty portal layouts, dashboards, timetables (`class_sessions`), batch notices | High | **Done** | `0008_timetables_and_portals.sql` (created; apply in Supabase SQL editor) | Role-scoped navigation (`/student/*`, `/faculty/*`), 401 auth boundary checks, desktop/mobile layout & console checks |
| **4** | Session-based Attendance (`Present/Absent/Late/Excused`), unique constraint, Admin `attendance_corrections` + audit | High | **Done** | `0009_attendance_system.sql` (created; apply in Supabase SQL editor) | Duplicate prevention, faculty assignment guard, audit log |
| **5** | Google Drive Study Materials (`study_materials`, strict URL validation, batch scoping) | High | **Done** | `0010_study_materials.sql` (created; apply in Supabase SQL editor) | Batch isolation, invalid URL rejection |
| **6** | Assignments, protected Storage/link submissions & Faculty evaluations (`submission_evaluations`) | High | **Done** | `0011_assignments_system.sql` (created; apply in Supabase SQL editor) | Batch-scoped visibility, signed URLs, grading workflow |
| **7** | Online CBT + Offline Exams: Batch Exam Templates (`exam_templates`), Faculty custom questions/options/timing/marks (`exam_questions`), Student server-timed CBT runner (`exam_attempts`, `exam_answers`) & `student_marks` | High | **Done** | `0012_examinations_cbt.sql` (created; apply in Supabase SQL editor) | Hidden answer key check, timer expiry enforcement, scoring math |
| **8** | Admin Result Approval & Finalization (`result_approvals`), pure-JS `pdf-lib` + `qrcode` PDF Report Cards (`report_cards`), Public QR Verification (`/verify/result/:token`) | High | **Done** | `0013_report_cards_qr.sql` (created; apply in Supabase SQL editor) | Faculty cannot finalize, PDF accuracy, hash lookup, revocation test |
| **9** | Fee Tracking (`fee_structures`, `student_fee_accounts`, `fee_installments`, `fee_payments`) | Medium | **Done** | `0014_fee_management.sql` (created; apply in Supabase SQL editor) | Append-only adjustments, student read-own isolation |
| **10** | Institute Analytics, Full Audit Logs, Vercel Serverless Bundle Audit & End-to-End QA | Critical | **Done** | None / indexes in `0006`–`0014` | Full E2E across all 3 portals + public verification + CI |

---

## Known Notes & Migration Status
- **Migrations Pending Execution (`0006`–`0014`):** Apply `supabase/migrations/0006_auth_profiles_rbac.sql`, `0007_academics_core.sql`, `0008_timetables_and_portals.sql`, `0009_attendance_system.sql`, `0010_study_materials.sql`, `0011_assignments_system.sql`, `0012_examinations_cbt.sql`, `0013_report_cards_qr.sql`, and `0014_fee_management.sql` sequentially in your Supabase SQL editor (after `0001`–`0005`), and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SECRET_KEY` on the server to provision and persist Student/Faculty accounts, batches, enrollments, timetables, attendance, study materials, assignments, submissions, online CBT tests, batch templates, exam marks, QR-verified PDF report cards, and fee tracking ledgers.
- Workspace container currently has no local `.git` history; changes must be synced to a dedicated feature branch (`feature/student-faculty-portals`) before any staging/production release.
- Staging Vercel + Staging Supabase verification is mandatory prior to running any migration on production Supabase.
