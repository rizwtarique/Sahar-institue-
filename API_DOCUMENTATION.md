# API_DOCUMENTATION.md

All endpoints return JSON and validate payloads using shared Zod schemas (`src/lib/validation.ts`).

## Public Endpoints
| Method | Endpoint | Host | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Express & Vercel | Returns `{ ok: true, supabaseConfigured: boolean }` |
| `GET` | `/api/public/site` | Express & Vercel | Returns published, non-sample `courses`, `faculty`, verified `results`, and public `notices` |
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

## Admin Endpoints (`server.ts`, Require `Authorization: Bearer <token>`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/admin/auth/status` | Reports whether first-run setup or env override is active |
| `POST` | `/api/admin/auth/setup` | One-time first-run password claim (`scrypt` hashed, min 8 chars) |
| `POST` | `/api/admin/auth/login` | Verifies admin passcode/hash and returns HMAC-SHA256 Bearer token (12h TTL) |
| `GET` | `/api/admin/overview` | Returns enquiries, courses, faculty, results, notices, audit logs, and `storageMode` |
| `GET` | `/api/admin/audit-logs` | Returns latest 100 administrative activity entries |
| `PATCH` | `/api/admin/enquiries/:id` | Updates enquiry status and/or `adminNotes` |
| `DELETE` | `/api/admin/enquiries/:id` | Deletes an enquiry record |
| `POST` / `PATCH` | `/api/admin/courses` / `/:id` | Creates or toggles published state of courses |
| `POST` / `PATCH` | `/api/admin/faculty` / `/:id` | Creates or toggles published state of faculty profiles |
| `POST` / `PATCH` | `/api/admin/results` / `/:id` | Creates or publishes results (enforces `permissionConfirmed === true`) |
| `POST` / `PATCH` | `/api/admin/notices` / `/:id` | Creates or toggles published state of notices |
