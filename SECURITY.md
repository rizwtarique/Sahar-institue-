# SECURITY.md

## Safeguards Implemented
- **Server-side secret isolation:** `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSCODE`, and `SESSION_SECRET` are read strictly from server `process.env` and never bundled into client assets.
- **No hardcoded credentials:** Zero API keys, default admin passwords, or mock tokens exist in source code or `.env.example`.
- **Password & session security:** Admin passwords set via first-run claim are hashed with `crypto.scryptSync` + per-password salt and verified with `crypto.timingSafeEqual`. Session tokens are HMAC-SHA256 signed (12h TTL) and kept exclusively in React memory (never written to `localStorage`/`sessionStorage`).
- **Database Row Level Security:** Every table in `supabase/migrations/` enables RLS. `public.is_admin()` pins `search_path = public`. `public_results` enforces a database-level `check (not is_published or permission_confirmed = true)` constraint.
- **Enquiry spam & abuse controls:** Shared Zod schema validation, hidden honeypot trap, per-IP rate limiting on Express (`15 req / 60s`), JSON body limit (`250kb`), and clean `400` response on malformed JSON.
- **Safe client rendering & exports:** CSV export (`sanitizeCsvCell`) neutralizes formula injection prefixes (`=`, `+`, `-`, `@`). WhatsApp and dynamic URLs are validated via `isSafeHref` / `buildWhatsAppUrl`.
- **Audit logging:** Admin logins, setup claims, enquiry updates/deletions, and result publishing events are recorded in `audit_logs`.
- **HTTP headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

## Required Operational Actions
1. **Rotate any Supabase `service_role` / secret key that was ever shared in chat, screenshots, or tickets.**
2. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), `SESSION_SECRET`, and `ADMIN_PASSCODE` in your hosting platform's secret manager (Vercel / Cloud Run / AI Studio Secrets).
3. Apply both `supabase/migrations/0001_initial_schema.sql` and `0002_hardening_and_audit.sql` before enabling production traffic.
4. Before going live at high scale, replace in-memory rate limiting with a distributed store (e.g., Upstash Redis / Vercel Edge Config) and move admin auth to Supabase Auth MFA/JWT if multiple staff accounts are required.
