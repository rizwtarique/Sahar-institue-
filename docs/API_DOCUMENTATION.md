# SAHAR INSTITUTE — API Architecture & Endpoints

## 1. Dual-Runtime Parity & Vercel Function Constraint

All backend routes run in two identical environments:
- **Local / Node (`server.ts`):** Express app on port `3000`.
- **Vercel Serverless (`/api/*.ts` + `vercel.json` rewrites):** Grouped route dispatchers so total serverless functions stay well under Vercel Hobby's **12-function limit**.

### Existing Deployed Endpoints (Preserved)

| Vercel Handler | Express Mount | Endpoints |
| --- | --- | --- |
| `api/health.ts` | `/api/health` | `GET /api/health` |
| `api/public/site.ts` | `/api/public/site` | `GET /api/public/site` (published courses, faculty, results, notices) |
| `api/public/extras.ts` | `/api/public/extras`, `/api/public/appointments` | `GET /api/public/extras` (success stories, prospectus, Google reviews), `POST /api/public/appointments` |
| `api/enquiries.ts` | `/api/enquiries` | `POST /api/enquiries` (Zod + honeypot + IP rate limit) |
| `api/prospectus/download.ts` | `/api/prospectus/:id/download` | `GET /api/prospectus/:id/download` (short-lived signed Storage URL) |
| `api/admin.ts` | `/api/admin/*` | CAPTCHA, admin login/logout/me, overview, enquiries, courses, faculty, faculty videos, results, notices, stories, prospectus, appointments, Google reviews, analytics, settings, audit logs, media upload/import |

---

## 2. Planned Grouped Portal Routers (Phases 1–10)

Rather than adding dozens of single-route Vercel files, new IMS endpoints will be organized into **3 new grouped routers + `api/admin.ts` extensions** (total = **9** Vercel serverless functions):

| Planned Router | `vercel.json` Rewrite | Responsibilities |
| --- | --- | --- |
| **Extended `api/admin.ts`** | `/api/admin/(.*)` → `/api/admin?route=$1` | Admin + Faculty dual-role login dispatch (`/api/admin/auth/login` supports `loginAs: 'admin' \| 'faculty'` with strict server role checks), user/account provisioning, courses/subjects/sessions/batches/classrooms/timetable CRUD, attendance corrections, result approvals, QR report card issuance/revocation, fee structures/payments, analytics. |
| **New `api/student.ts`** | `/api/student/(.*)` → `/api/student?route=$1` | Student login/logout/me, first-login password change, student dashboard, timetable, attendance, batch Drive materials, assignments & submissions, CBT active test fetch/start/autosave/submit, results, PDF report card download, fees & batch notices. |
| **New `api/faculty.ts`** | `/api/faculty/(.*)` → `/api/faculty?route=$1` | Faculty login/logout/me (shared logic with `/admin/login` Faculty option), first-login password change, assigned batches/students, timetable, session attendance marking, Drive material publishing, assignments & evaluations, Batch Exam Template CRUD, CBT question/option authoring, offline marks entry & submission for Admin approval. |
| **New `api/verify.ts`** | `/api/verify/(.*)` → `/api/verify?route=$1` | Public rate-limited QR report card token verification (`GET /api/verify/result/:token`) + optional document integrity check. |

---

## 3. Standard API Conventions

- Every mutating endpoint validates payloads with **Zod** (`src/lib/*`).
- Cookie-authenticated mutating requests verify origin / `X-Requested-With` CSRF rules.
- Every endpoint enforces rate limits (`lib/security.ts`) and returns explicit HTTP errors (`400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`) without swallowing failures behind `200 OK`.
- Never expose `SUPABASE_SECRET_KEY`, `exam_questions.correct_option_ids` (to students), or raw `verification_token_hash` values in API responses.
