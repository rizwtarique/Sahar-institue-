# SAHAR INSTITUTE — System Architecture (Phase 0 Baseline & IMS Target)

This document maps the **actual implemented repository** alongside the **Phase 1–10 Institute Management System (IMS) architecture**, documenting verified constraints and conflict resolutions before any portal code is written.

---

## 1. Verified Current Stack

| Layer | Implemented Files / Packages | Notes |
| --- | --- | --- |
| **Frontend** | `React 19`, `TypeScript`, `Vite 8`, `Tailwind CSS v4`, `Framer Motion`, `Lucide React`, `Recharts` | SPA routed via `src/App.tsx` and `src/lib/routes.ts`. Admin bundle code-split via `React.lazy`. |
| **Local / Node Backend** | `server.ts` (`Express 4`, port `3000`) | Mounts Vite middlewares in dev; serves `dist/` in prod. Uses Supabase when configured, with `data/store.json` local CMS fallback. |
| **Vercel Serverless API** | `api/health.ts`, `api/enquiries.ts`, `api/admin.ts`, `api/public/site.ts`, `api/public/extras.ts`, `api/prospectus/download.ts` | Dual-parity handlers importing `.js` ESM specifiers from `lib/*` and `src/lib/*`. Routed via `vercel.json`. |
| **Database & Storage** | Supabase PostgreSQL + Supabase Auth + Supabase Storage (`sahar-media`, `sahar-prospectus`) | Schema managed via additive SQL migrations `supabase/migrations/0001`–`0005`. |
| **Security Core** | `lib/serverAuth.ts`, `lib/security.ts`, `lib/mediaService.ts`, `lib/integrations.ts` | HMAC-SHA256 HttpOnly cookie + Bearer sessions (`12h` TTL), SVG CAPTCHA, IP rate limiting, CSRF origin/header verification, Sharp WebP media pipeline. |

---

## 2. Preserved Production Public & Admin Features

All Phase 1–10 IMS work **must preserve** these existing verified production workflows:
- **Public Website Routes (`src/lib/routes.ts`):** `/`, `/about`, `/courses`, `/courses/jee`, `/courses/neet`, `/faculty`, `/results`, `/success-stories`, `/admissions`, `/gallery`, `/contact`.
- **Admin CMS Modules (`src/pages/AdminDashboardPage.tsx`):**
  - `overview`, `enquiries` (**Call + Mark Done**), `appointments`, `stories` (`/success-stories` verification + granular consent), `faculty`, `faculty_videos`, `results`, `notices`, `courses`, `prospectus`, `reviews` (live Google Places reviews + visibility toggles), `analytics`, `settings`, `audit`.
- **Existing Security Hardening:** Single-use SVG CAPTCHA on login, per-route rate limiting (`RATE_LIMITS`), honeypot spam trap on `/api/enquiries`, private prospectus signed downloads, and SSRF-safe media URL import.

---

## 3. Target 3-Portal Topology

```text
                       ┌──────────────────────────┐
                       │   Vite + React + TS SPA  │
                       └─────────────┬────────────┘
         ┌───────────────────────────┼───────────────────────────┐
         ▼                           ▼                           ▼
 ┌───────────────┐           ┌───────────────┐           ┌───────────────┐
 │ Public Site   │           │ Admin Portal  │           │ Faculty &     │
 │ /             │           │ /admin/login  │           │ Student       │
 │ /faculty      │           │ (Admin|Faculty│           │ Portals       │
 │ /courses      │           │  role option) │           │ /faculty/login│
 │ /verify/      │           │ /admin/*      │           │ /student/login│
 │  result/:token│           └───────┬───────┘           └───────┬───────┘
 └───────┬───────┘                   │                           │
         └───────────────────────────┼───────────────────────────┘
                                     ▼ (HTTPS + HttpOnly Cookie / Bearer)
               ┌───────────────────────────────────────────┐
               │   Express (server.ts)  /  Vercel (/api/*) │
               │   Grouped Router Dispatchers              │
               └─────────────────────┬─────────────────────┘
                                     ▼
               ┌───────────────────────────────────────────┐
               │  Supabase Auth  +  PostgreSQL (RLS)  +    │
               │  Supabase Storage (Buckets & Signed URLs) │
               └───────────────────────────────────────────┘
```

---

## 4. Phase 0 Audit: Identified Conflicts & Resolutions

| # | Conflict / Constraint | Resolution Locked for Phases 1–10 |
| --- | --- | --- |
| **1** | **Public `/faculty` route vs. Faculty Portal** | Keep exact `/faculty` **public** (existing department showcase & faculty videos). Mount the private portal at `/faculty/login`, `/faculty/dashboard`, `/faculty/attendance`, `/faculty/materials`, `/faculty/assignments`, `/faculty/tests`, `/faculty/evaluation`, `/faculty/results`, `/faculty/performance`, `/faculty/profile`. |
| **2** | **`/admin/login` supporting Admin + Faculty login** | Add an explicit **Administrator \| Faculty** portal selector on `/admin/login`. **Security rule:** the selector only indicates expected destination; the server enforces role strictly from trusted Supabase `profiles.role` / `ADMIN_PASSCODE`, returning `403` on mismatch. `/faculty/login` also signs directly into Faculty Portal. |
| **3** | **Vercel serverless function cap (12 on Hobby)** | Currently 6 files exist under `api/`. **Do not** create 25+ separate endpoint files. Use grouped routers (`api/admin.ts`, `api/student.ts`, `api/faculty.ts`, `api/verify.ts`) + `vercel.json` rewrites, keeping `server.ts` in 1:1 parity. |
| **4** | **Existing tables vs. Blueprint ERD** | Existing `0001`–`0005` already define `profiles`, `courses`, `batches`, `students`, `attendance`, `tests`, `test_results`, `assignments`, `assignment_submissions`, `faculty`, `notices`, `audit_logs`, `fee_records`. Extend cleanly via additive `0006`+ migrations—never duplicate tables. |
| **5** | **Online CBT Tests missing from Section 6 ERD** | Phase 7 adds normalized CBT entities: `exam_templates` (per-batch reusable rules), `exam_questions`, `exam_question_options`, `exam_attempts`, and `exam_answers` with server-enforced timers and hidden answer keys. |
| **6** | **PDF & QR Generation on Vercel Serverless** | Avoid headless Chromium / Puppeteer (exceeds Vercel bundle/cold-start limits). Use pure-JS **`pdf-lib` + `qrcode`** for server-side QR-embedded report cards. |
| **7** | **`public.faculty` CMS vs. Portal Teachers** | Existing `faculty` rows power the public showcase (`profile_id` nullable). Keep `is_published`/`is_archived` for public site, and add `faculty_code` + `is_portal_active` so public profiles and portal teacher accounts can link cleanly without forcing every public bio to be a login user. |
| **8** | **Auth Trigger (`0003_admin_rbac.sql`)** | `handle_new_auth_user()` currently sets every non-admin signup to `'student'`. Update cleanly in `0006` to accept server-set `app_metadata.role` (`'admin' \| 'faculty' \| 'student'`), defaulting public signups to `'student'`, while adding `must_change_password` and `is_active` on `profiles`. |
| **9** | **No local `.git` metadata in sandbox container** | Workspace does not contain a `.git` folder; branching to `feature/student-faculty-portals` is managed via GitHub export/sync while keeping all migrations additive and backwards-compatible with `main`. |
