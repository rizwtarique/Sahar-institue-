# SAHAR INSTITUTE — Staging, Migration & Deployment Guide

## 1. Branch & Environment Strategy

- **Production branch (`main`):** Kept clean and deployable at all times.
- **Feature branch (`feature/student-faculty-portals`):** All Phase 1–10 IMS development and migrations must be committed to this branch and tested against staging before merging.
- *(Note: The current AI Studio container workspace does not carry a local `.git` folder; export/sync to the GitHub repository branch `feature/student-faculty-portals` when pushing).*
- **Never deploy directly to production without explicit approval.**

---

## 2. Required Environment Variables (Vercel & Local `.env`)

### Server-Only Variables (NEVER prefix with `VITE_` or `NEXT_PUBLIC_`)
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)
- `SESSION_SECRET` (strong random 32+ byte hex secret for cookie/CAPTCHA signing)
- `ADMIN_PASSCODE` (existing Admin fallback passcode, optional if Supabase Admin Auth only)
- `ADMIN_EMAIL`
- `GOOGLE_PLACES_API_KEY` / `GOOGLE_PLACE_ID` / `GOOGLE_REVIEWS_URL` (for Google Reviews)

### Client-Safe Variables (`VITE_`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_INSTITUTE_PHONE`, `VITE_WHATSAPP_NUMBER`, `VITE_INSTITUTE_EMAIL`

> Verify in Vercel Project Settings that `SUPABASE_SECRET_KEY`, `SESSION_SECRET`, and `ADMIN_PASSCODE` are assigned **server-side** and never duplicated with `VITE_`.

---

## 3. Controlled Migration Order

1. Verify existing production/staging baseline has migrations **`0001` through `0005`** applied cleanly.
2. Back up database / enable Supabase automated backups before applying any `0006+` migration.
3. Apply `0006+` migrations strictly in sequence on **Staging Supabase** first.
4. Confirm RLS is enabled on every newly created table (`select tablename, rowsecurity from pg_tables where schemaname = 'public'`).
5. Run API, RBAC, CBT, and QR verification tests on staging before promoting to production.

---

## 4. Serverless Packaging Checks (Vercel)

- Confirm `vercel.json` rewrites match `/api/admin/(.*)`, `/api/student/(.*)`, `/api/faculty/(.*)`, `/api/verify/(.*)`, and fallback `/((?!api/).*)` → `/index.html`.
- Keep total serverless function count under Vercel Hobby's **12-function limit** by keeping grouped routers (`api/admin.ts`, `api/student.ts`, `api/faculty.ts`, `api/verify.ts`, `api/enquiries.ts`, `api/health.ts`, `api/public/site.ts`, `api/public/extras.ts`, `api/prospectus/download.ts`).
- Bundle-check each `/api/*.ts` entry cleanly with `esbuild` before release.

---

## 5. Rollback Plan

- **Application Code:** Instant rollback via **Vercel → Deployments → Promote Previous Production Deployment** or reverting the merge commit on GitHub.
- **Database:** All `0006+` migrations are strictly additive (`if not exists`), ensuring rolling back application code never crashes existing public/admin tables.
