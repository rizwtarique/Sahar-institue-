# ARCHITECTURE.md

This document describes the **actual implemented architecture** of SAHAR INSTITUTE.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Lucide React
- **Backend (Local / Node hosts):** Express 4 (`server.ts`) mounting Vite middleware in development and serving `dist/` in production
- **Serverless Adapters (Vercel):** `api/health.ts`, `api/public/site.ts`, and `api/enquiries.ts`
- **Database:** Supabase PostgreSQL (`supabase/migrations/0001_initial_schema.sql` & `0002_hardening_and_audit.sql`) with atomic local JSON fallback (`data/store.json`) when Supabase tables or credentials are absent in development
- **Validation:** Shared Zod schemas (`src/lib/validation.ts`) reused across client forms, Express endpoints, and Vercel serverless handlers

## Routing Architecture
- Client routes are defined in `src/lib/routes.ts` (`ROUTE_META`).
- Unknown paths fall through to `NotFoundPage` (`src/pages/NotFoundPage.tsx`) with `noindex, nofollow` meta tags and navigation links back to valid pages.
- Heavy administrative code (`AdminDashboardPage`) is code-split via `React.lazy` + `<Suspense>` so public visitors never download dashboard JavaScript.
- An accessible `ErrorBoundary` (`src/components/ui/ErrorBoundary.tsx`) wraps rendered route views.

## Data Flow
```text
Public Browser ──► React SPA ──► GET /api/public/site  ──► Supabase (or filtered local store)
                             ──► POST /api/enquiries   ──► Zod validation + Honeypot + Rate Limit
                                                       ──► Supabase enquiries (or local store)

Admin Browser  ──► Lazy AdminDashboardPage ──► /api/admin/auth/login (scrypt / env override)
                                           ──► HMAC-SHA256 Bearer token (in-memory only)
                                           ──► /api/admin/* CRUD + Audit Logs
```

## Design Decision: No Student Portal in Current Release
The Student Portal was intentionally deferred by the project owner to focus launch on the public website, admission enquiry pipeline, direct parent-faculty communication, and Admin Console. Database tables for future student expansion (`students`, `attendance`, `tests`, `test_results`, `assignments`, `assignment_submissions`, `fee_records`) remain prepared with strict Row Level Security in `supabase/migrations/`.
