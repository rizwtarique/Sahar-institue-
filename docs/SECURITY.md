# SAHAR INSTITUTE — Security, RBAC & RLS Architecture

## 1. Non-Negotiable Security Principles

1. **Frontend is never a security boundary.** Hiding links or showing a role switcher on `/admin/login` never grants permission—all role checks run server-side and in PostgreSQL RLS.
2. **Server-only secrets.** `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSCODE`, and `SESSION_SECRET` must never use `VITE_` or `NEXT_PUBLIC_` prefixes.
3. **Strict account creation.** Students and Faculty cannot self-register. Only verified Administrators create Student/Faculty accounts via server-side `supabase.auth.admin.createUser()`.
4. **Forced first-login password reset.** Newly provisioned accounts carry `profiles.must_change_password = true`; API endpoints and portal guards require a password change before accessing portal data.

---

## 2. Authentication & Role Matrix

### Login Flows
- **`/admin/login` (Administrator | Faculty switcher):**
  - Requires valid SVG CAPTCHA + per-IP rate limiting (`RATE_LIMITS.adminLogin`).
  - **Administrator mode:** verifies `ADMIN_PASSCODE` or Supabase Auth with `profiles.role = 'admin'` → issues Admin session (`role: 'admin'`). Rejects non-admins with `403`.
  - **Faculty mode:** verifies Supabase Auth with `profiles.role = 'faculty'` AND `profiles.is_active = true` → issues Faculty session (`role: 'faculty'`) redirecting to `/faculty/dashboard` (or password-change screen if first login). Rejects students or deactivated accounts with `403`.
- **`/faculty/login`:** Dedicated Faculty sign-in using the exact same server-enforced `faculty` validation.
- **`/student/login`:** Dedicated Student sign-in verifying `profiles.role = 'student'` AND `profiles.is_active = true`.

### Permission Boundaries

| Capability | Admin | Faculty | Student |
| --- | --- | --- | --- |
| Create Student / Faculty accounts & assign roles | Yes | No | No |
| Manage courses, batches, subjects, classrooms, timetable | Yes | View assigned | View enrolled |
| View student records | All | Assigned batches only | Own profile only |
| Mark attendance | Oversight + audited corrections | Assigned sessions/batches only | View own |
| Publish Google Drive materials | Yes | Assigned batches/subjects only | Read assigned batch |
| Create assignments / evaluate submissions | Oversight | Assigned batches/subjects | Submit own only |
| Create Batch Exam Templates & CBT questions | Yes | Assigned batches/subjects | Attempt assigned CBT only |
| Enter examination marks | Review / override (audited) | Assigned batches/subjects | No |
| **Finalize results & issue/revoke QR report cards** | **Yes** | **No** | Download own |
| Manage fees & payment entries | Yes | No | View own dues/receipts |

---

## 3. Specialized Security Controls (Phases 4–9)

### Online CBT Exam Protection (Phase 7)
- Answer keys (`correct_option_ids`) are stored exclusively server-side and excluded from `GET /api/student/tests/:id` queries until the attempt is submitted and results are released.
- Exam timing is enforced server-side (`expires_at = min(started_at + duration, ends_at)`). Late answers after `expires_at` are rejected.
- One active attempt per student per exam (`unique(examination_id, student_id)`).

### QR Report Card Integrity (Phase 8)
- QR embeds an unpredictable `256-bit` URL token (`/verify/result/:token`), **not** a student ID or raw marks payload.
- Database stores only `sha256(token)` in `report_cards.verification_token_hash`, plus `version`, `status ('active' | 'revoked')`, and optional `pdf_sha256`.
- `/api/verify/result/:token` is rate-limited and returns **only** finalized official marksheet details (never phone, email, address, or fee balance).

### Google Drive Materials & Private Uploads (Phases 5–6)
- Drive URLs are validated strictly against HTTPS `drive.google.com` / `docs.google.com` URLs; never rendered as raw HTML or unsafe schemes.
- Student assignment file uploads (Phase 6) use a private Supabase Storage bucket (`sahar-submissions`) with MIME/size validation and expiring signed URLs (`120s`).
