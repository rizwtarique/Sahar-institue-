# DEPLOYMENT.md

## Option A: Vercel (Public Site + Serverless Enquiry API)
1. Push this repository to GitHub.
2. Import the repository in **Vercel → Add New Project**.
3. `vercel.json` configures Vite builds (`npm run build` → `dist/`) and SPA rewrites while routing `/api/*` requests to serverless functions (`api/enquiries.ts`, `api/public/site.ts`, `api/health.ts`).
4. Add server-side environment variables in **Vercel → Project Settings → Environment Variables**:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)
5. Run both SQL migrations (`0001_initial_schema.sql`, `0002_hardening_and_audit.sql`) in your Supabase SQL Editor.
6. Deploy and verify `GET /api/health` returns `{"ok":true,"supabaseConfigured":true}` and test submitting `/admissions`.

> **Note:** The full `/admin/*` management console runs on `server.ts`. To host both the public site and full admin console together on one URL, deploy `server.ts` using Option B below.

## Option B: Persistent Node Host (Cloud Run / Railway / Render)
1. Set `NODE_ENV=production`, `PORT=3000`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET`, and `ADMIN_PASSCODE`.
2. Build with `npm run build`.
3. Start with `npm start` (`node server.ts`).

## Verification & Rollback
- CI (`.github/workflows/ci.yml`) runs `npm run lint`, `npm test`, and `npm run build` on pushes and PRs to `main`.
- On Vercel, roll back instantly from **Deployments → Promote Previous Deployment**.
- Keep automated daily PostgreSQL backups enabled in your Supabase dashboard before destructive changes.
