# ENVIRONMENT_SETUP.md

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in only the variables needed for your environment:
   - **Local dev (no Supabase required):** leave Supabase keys blank; `server.ts` stores data atomically in `data/store.json`.
   - **Supabase connected:** set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`). Never prefix secret keys with `VITE_` or `NEXT_PUBLIC_`.
   - **Admin authentication:** set `ADMIN_PASSCODE` to lock `/admin/login` to a known password, or leave blank to claim a one-time `scrypt`-hashed password on first visit.
   - **Session signing:** set a random 32+ character `SESSION_SECRET` in production so tokens survive restarts.
   - **Verified contact overrides:** `+91 7990097502`, `917990097502`, and `rizwtarique4@gmail.com` are already configured as defaults in `src/lib/config.ts`; override with `VITE_INSTITUTE_PHONE`, `VITE_WHATSAPP_NUMBER`, or `VITE_INSTITUTE_EMAIL` only if contact details change.
3. Never commit `.env` or paste secret keys into chat, issues, or pull requests.
