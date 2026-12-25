# DATABASE_SCHEMA.md

Schema definitions live under `supabase/migrations/`:
- `0001_initial_schema.sql`: Core tables and baseline Row Level Security (RLS) policies
- `0002_hardening_and_audit.sql`: Additive hardening migration adding `audit_logs`, `fee_records`, `updated_at` triggers, performance indexes, `SECURITY DEFINER` `search_path` fix, and explicit write policies

## Active Public & Admin Tables
| Table | Purpose | Public Read | Anonymous Write |
| --- | --- | --- | --- |
| `courses` | Classroom programs (`JEE`, `NEET`, `FOUNDATION`) | Published rows only | No |
| `batches` | Course batch schedules | Active rows only | No |
| `enquiries` | Student admission enquiries | **Never** (admin only) | Insert only (`consent_to_contact = true`, `status = 'new'`) |
| `faculty` | Verified faculty profiles | Published rows only | No |
| `public_results` | Verified student achievements | Only `is_published = true AND permission_confirmed = true` | No |
| `notices` | Campus announcements | Only `is_published = true AND audience = 'all'` | No |
| `audit_logs` | Administrative activity history | **Never** (admin only) | No |

## Prepared Future Tables (Protected with RLS)
`profiles`, `students`, `attendance`, `tests`, `test_results`, `assignments`, `assignment_submissions`, and `fee_records` are defined with strict `auth.uid()` ownership and admin-role checks so the Student Portal can be re-enabled later without destructive schema changes.

## Applying Migrations
Run both files in order inside the **Supabase SQL Editor** (or via `supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_hardening_and_audit.sql`
