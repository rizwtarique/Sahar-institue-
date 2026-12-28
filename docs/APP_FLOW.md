# SAHAR INSTITUTE — Application & Portal Flows

## 1. Portal Routing & Login Entry Points

| Route | Access | Purpose |
| --- | --- | --- |
| `/` – `/contact`, `/success-stories` | Public | Existing institute marketing site, courses, results, Google reviews, prospectus & enquiry form. |
| `/faculty` | Public | Existing Faculty & Departments directory + Faculty Videos (remains 100% public). |
| `/verify/result/:token` | Public | QR-scanned official marksheet verification endpoint & view (exposes zero private PII). |
| `/admin/login` | Admin & Faculty Entry | Unified login form with **Administrator \| Faculty** selector, CAPTCHA, and rate limiting. |
| `/admin/*` | Admin Only | Institute oversight, user provisioning, academics, exam approvals, QR report cards, fees, CMS & audit logs. |
| `/faculty/login` | Faculty Entry | Dedicated Faculty sign-in (also reachable via `/admin/login` → Faculty option). |
| `/faculty/*` | Faculty Only | Assigned batches, timetable, attendance, Google Drive notes, assignments, CBT/offline tests & marks entry. |
| `/student/login` | Student Entry | Student Portal sign-in (accounts created exclusively by Admin). |
| `/student/*` | Student Only | Timetable, attendance, Drive notes, homework, CBT online tests, results, QR report cards & fee dues. |

---

## 2. Authentication & Onboarding Flow

1. **Account Creation (Admin Only):**
   - Admin creates a Student or Faculty record and selects assigned Course/Batch or Batch/Subject mappings.
   - Server invokes `supabase.auth.admin.createUser()` (using `SUPABASE_SECRET_KEY`), sets `app_metadata.role`, creates `profiles` with `must_change_password = true` and `is_active = true`, and logs the action in `audit_logs`.
2. **First Login & Role Validation:**
   - User opens `/student/login`, `/faculty/login`, or `/admin/login` (with **Administrator \| Faculty** selector).
   - Server verifies credentials + CAPTCHA + active status + role match (`profiles.role`).
   - Selecting `Administrator` on `/admin/login` with a Faculty account (or vice-versa, or Student at `/admin/login`) returns `403 Forbidden`.
   - When `must_change_password = true`, portal redirects immediately to the forced password update screen before unlocking dashboard endpoints.
3. **Admin Passcode Coexistence:**
   - `ADMIN_PASSCODE` login on `/admin/login` (when **Administrator** is selected) remains active alongside Supabase Auth Admin login so existing administrative access is never broken.

---

## 3. Academic & Classroom Workflows

### Attendance Flow (Phase 4)
1. Admin schedules `batches` and `class_sessions` (batch, subject, faculty, classroom, start/end).
2. Faculty opens a scheduled session (or batch/date) and marks `Present`, `Absent`, `Late`, or `Excused` (unique per student per session).
3. Students see real-time daily records and attendance percentage.
4. Only Admin can amend locked attendance via `attendance_corrections` (requiring a reason and writing to `audit_logs`).

### Google Drive Study Materials Flow (Phase 5)
1. Faculty chooses an assigned `batch_id` and `subject_id`, enters title, description, and category (`PDF notes`, `Study documents`, `Question papers`, `Recorded lectures`, `Reference materials`).
2. Server validates `https://drive.google.com/...` or `https://docs.google.com/...` URL patterns (no unsafe schemes or arbitrary iframe embedding).
3. Published items appear exclusively to students enrolled in that batch, with clear Drive access-troubleshooting prompts.

### Assignments & Submissions Flow (Phase 6)
1. Faculty creates an assignment for an assigned batch & subject with due date and optional attachment/Drive link.
2. Enrolled students submit homework (supporting private Supabase Storage PDF/image upload via signed URLs and/or validated resource URL).
3. Assigned Faculty reviews submissions, assigns marks & feedback (`submission_evaluations`).

---

## 4. Phase 7: Online CBT Exam & Batch Template Flow

1. **Batch Exam Template (`exam_templates`):**
   - Admin or assigned Faculty configures a template for a batch (e.g., default duration in minutes, total marks, default positive/negative marking such as `+4 / -1`, section rules, instructions).
   - Every batch has at least one reusable template so new tests stay consistent.
2. **Faculty CBT Exam & Question Authoring:**
   - Faculty creates a test linked to a batch & subject (pre-filled from the batch template, with overrides allowed for duration, marks, negative marks, and schedule window `starts_at` / `ends_at`).
   - Faculty adds custom questions (`exam_questions`) with flexible option counts (2, 4, or custom options), optional diagram upload, per-question positive/negative marks, and server-side correct answer key.
3. **Student Online Test Execution:**
   - Enrolled students see published active tests in `/student/tests`.
   - Starting creates a server-tracked `exam_attempts` row with `expires_at = min(started_at + duration_minutes, ends_at)`.
   - Answer keys are **never sent** to the student browser prior to completion.
   - Answers auto-save (`exam_answers`); on submission or timer expiry, server grades responses and populates provisional `student_marks` (`status = 'submitted'`).

---

## 5. Result Approval & QR Report Card Flow (Phase 8)

1. Faculty enters offline marks or verifies CBT-computed provisional marks and clicks **Submit for Approval** (Faculty **cannot** finalize).
2. Admin reviews exam marks in `/admin/results`:
   - **Return for Correction** → unlocks marks for assigned Faculty revision.
   - **Approve & Finalize** → locks marks (`result_approvals`), creates audit event.
3. Admin issues downloadable **PDF Report Cards (`report_cards`)**:
   - Server generates a cryptographically random token (`32 bytes`), stores **only its SHA-256 hash**, generates PDF via `pdf-lib` + `qrcode` (institute header, student details, registration ID, course/batch/session, subject marks, total, percentage, official rank if applicable, attendance %, version/issue timestamp — **no faculty remarks or signature fields**), and optionally stores a PDF SHA-256 fingerprint.
4. Scanning the QR opens `/verify/result/:token`, which verifies the hashed token and revocation/version status and displays the official finalized result without exposing private account or fee data.
