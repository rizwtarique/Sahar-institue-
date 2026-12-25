# API_DOCUMENTATION.md

All endpoints return JSON and validate payloads using shared Zod schemas (`src/lib/validation.ts`).

## Public Endpoints
| Method | Endpoint | Host | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Express & Vercel | Returns `{ ok: true, supabaseConfigured: boolean }` |
| `GET` | `/api/public/site` | Express & Vercel | Returns published, non-archived, non-sample `courses`, ordered `faculty`, verified `results`, and public `notices` |
| `GET` | `/api/media/:folder/:id/:file` | Express | Serves locally stored WebP variants (`card.webp`, `detail.webp`, `thumb.webp`) with strict path confinement and immutable caching |
| `POST` | `/api/enquiries` | Express & Vercel | Validates and stores an admission enquiry (honeypot trap + rate limit on Express) |

### `POST /api/enquiries` Request Body
```json
{
  "studentName": "Aarav Khan",
  "parentName": "Optional Parent Name",
  "phone": "9876543210",
  "program": "JEE",
  "currentClass": "Class 11",
  "preferredCallbackTime": "Evening (4 PM – 7 PM)",
  "consentToContact": true,
  "sourcePage": "/",
  "website": ""
}
```
Returns `201 Created` with `{ ok: true, enquiry: { id, studentName, program, status, createdAt } }`.

## Admin Endpoints (`server.ts` & Vercel `/api/admin.ts`, Require Verified Admin Session Cookie or `Authorization: Bearer <token>`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/admin/auth/status` | Reports whether first-run setup or env override is active |
| `POST` | `/api/admin/auth/setup` | One-time first-run password claim (`scrypt` hashed, min 8 chars) |
| `POST` | `/api/admin/auth/login` | Verifies admin credentials and sets HTTP-only session cookie |
| `POST` | `/api/admin/auth/logout` | Revokes active session token and clears cookie |
| `GET` | `/api/admin/overview` | Returns enquiries, courses, ordered faculty, ordered results, notices, audit logs, and `storageMode` |
| `GET` | `/api/admin/audit-logs` | Returns latest 100 administrative activity entries |
| `PATCH` | `/api/admin/enquiries/:id` | Updates enquiry status and/or `adminNotes` |
| `DELETE` | `/api/admin/enquiries/:id` | Deletes an enquiry record |
| `POST` | `/api/admin/media/upload` | Accepts base64 PNG/JPEG/WebP (max 5 MB, route-scoped `8mb` JSON body limit), verifies real file bytes, optimizes into WebP `card`/`detail`/`thumb` + blur placeholder, stores in `sahar-media` or local fallback |
| `POST` | `/api/admin/media/import-url` | Validates public HTTPS URL (blocks local/private/metadata hosts, checks redirects and streaming 5 MB cap), downloads and optimizes image into WebP variants |
| `DELETE` | `/api/admin/media` | Deletes managed image variant assets from Storage or local disk |
| `POST` / `PATCH` | `/api/admin/courses` / `/:id` | Creates or toggles published state of courses |
| `POST` / `PATCH` / `DELETE` | `/api/admin/faculty` / `/:id` | Creates, edits, reorders, publishes/hides, archives/restores, or permanently deletes faculty (cleans up old/associated image assets) |
| `POST` / `PATCH` / `DELETE` | `/api/admin/results` / `/:id` | Creates, edits, reorders, publishes/unpublishes (enforces `permissionConfirmed === true`), archives/restores, or permanently deletes results (cleans up old/associated image assets) |
| `POST` / `PATCH` | `/api/admin/notices` / `/:id` | Creates or toggles published state of notices |

