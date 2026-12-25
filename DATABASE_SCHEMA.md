# DATABASE_SCHEMA.md

Schema definitions live under `supabase/migrations/`:
- `0001_initial_schema.sql`: Core tables and baseline Row Level Security (RLS) policies
- `0002_hardening_and_audit.sql`: Additive hardening migration adding `audit_logs`, `fee_records`, `updated_at` triggers, performance indexes, `SECURITY DEFINER` `search_path` fix, and explicit write policies
- `0003_admin_rbac.sql`: Administrator role-based access control setup for Supabase Auth
- `0004_cms_media_upgrade.sql`: Non-destructive CMS & Media upgrade extending `public.faculty` (`designation`, `achievements`, `photo_thumb_url`, `photo_detail_url`, `photo_blur`, `display_order`, `is_archived`, `updated_at`) and `public.public_results` (`percentile`, `stream_note`, `photo_thumb_url`, `photo_detail_url`, `photo_blur`, `display_order`, `is_archived`, `updated_at`), updating public RLS policies to exclude archived rows, and creating the `sahar-media` Storage bucket (public read, admin-only write/delete, 5 MB limit, PNG/JPEG/WebP only)

## Active Public & Admin Tables
| Table | Purpose | Public Read | Anonymous Write |
| --- | --- | --- | --- |
| `courses` | Classroom programs (`JEE`, `NEET`) | Published rows only | No |
| `batches` | Course batch schedules | Active rows only | No |
| `enquiries` | Student admission enquiries | **Never** (admin only) | Insert only (`consent_to_contact = true`, `status = 'new'`) |
| `faculty` | Verified faculty profiles with WebP photo variants & display ordering | Only `is_published = true AND is_archived = false` | No |
| `public_results` | Verified student achievements with WebP photo variants & exam/year ordering | Only `is_published = true AND permission_confirmed = true AND is_archived = false` | No |
| `notices` | Campus announcements | Only `is_published = true AND audience = 'all'` | No |
| `audit_logs` | Administrative activity history | **Never** (admin only) | No |

## Media Storage (`sahar-media`)
- Path pattern: `{faculty|results}/{assetId}/{card|detail|thumb}.webp`
- Variants generated server-side via `sharp` (auto-oriented, metadata stripped):
  - `card.webp` — max 640×640 cover crop
  - `detail.webp` — max 1000×1000 inside resize (no upscaling)
  - `thumb.webp` — 160×160 cover crop
  - Inline 16×16 WebP blur placeholder stored in `photo_blur`
- Access policies: public read; upload, update, and delete restricted to verified admin users. When Supabase Storage is unavailable locally, the server stores variants in gitignored `data/media/` and serves them via `GET /api/media/:folder/:id/:file`.

## Prepared Future Tables (Protected with RLS)
`profiles`, `students`, `attendance`, `tests`, `test_results`, `assignments`, `assignment_submissions`, and `fee_records` are defined with strict `auth.uid()` ownership and admin-role checks so the Student Portal can be re-enabled later without destructive schema changes.

## Applying Migrations
Run these files in order inside the **Supabase SQL Editor** (or via `supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_hardening_and_audit.sql`
3. `supabase/migrations/0003_admin_rbac.sql`
4. `supabase/migrations/0004_cms_media_upgrade.sql`

