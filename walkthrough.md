# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Prospectus Download & Identifier Validation | `api/prospectus/download.ts` | 41 | Vercel serverless deployments lacked `/api/prospectus/:id/download` and strict identifier validation, creating inconsistent path/ID handling between Express and serverless. | Medium | Fixed | Added dedicated Vercel serverless handler validating `/^[a-zA-Z0-9_-]{6,64}$/` identifiers, restricting queries to published non-archived records, and serving short-lived (120s) signed Storage URLs. |
| Local Prospectus Storage Path Confinement | `lib/integrations.ts` | 47 | Prospectus ID format needed strict containment verification so traversal patterns cannot resolve outside the prospectus directory. | Medium | Fixed | Enforced `^[a-zA-Z0-9_-]{6,64}$` validation and `path.resolve(...)` prefix verification inside `resolveLocalProspectusPath`, plus switched ID generation to `crypto.randomUUID()`. |
| Admin Success Story Consent & Update Parity | `api/admin.ts` | 1359 | Serverless `PATCH /api/admin/success-stories/:id` previously lacked parity with Express consent, verification-timestamp, and orphaned media cleanup rules. | Medium | Fixed | Added server-side schema merge validation, enforced `consentName` before publishing, stamped `verified_at`/`verified_by`, removed replaced images, and recorded an audit log entry. |
| Unsafe Link Rendering on Prospectus Banner | `src/components/public/ProspectusBanner.tsx` | 26 | Prospectus download link rendered `prospectus.fileUrl` without a client-side protocol allowlist guard. | Low | Fixed | Wrapped `prospectus.fileUrl` with `isSafeHref()` before setting the anchor `href`, rejecting `javascript:` or non-HTTP/relative URLs. |
| Silent Enquiry Persistence Fallback | `src/components/forms/AdmissionEnquiryForm.tsx` | 73 | Failed `/api/enquiries` submissions could be masked behind the WhatsApp handoff UI without informing the visitor or offering a retry. | Low | Fixed | Preserved synchronous WhatsApp launch while adding explicit `saveState` feedback (`saving` / `saved` / `error`) and a visible **Retry Save** control on failure. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Admin Session & Passcode Verification | `lib/serverAuth.ts` | Signs HMAC-SHA256 tokens (`HttpOnly`, `SameSite`, `Secure` on HTTPS), compares passcodes in constant time via SHA-256 digests (`safeEqualStrings`), supports per-token revocation (`revokeSession`), and derives signing entropy from server-only secrets. |
| Brute-Force, CAPTCHA & Spam Controls | `lib/security.ts` | Enforces sliding-window per-IP rate limits across login, CAPTCHA generation, setup, enquiry submission, and media uploads; issues single-use HMAC-signed SVG CAPTCHA challenges; and drops honeypot-triggered form submissions. |
| SSRF & Image Upload Hardening | `lib/mediaService.ts` | Verifies uploaded/imported images by magic bytes (blocking SVG, HTML, and XML), enforces 5 MB and 40 MP limits, blocks loopback/private/CGNAT/link-local/metadata IPs via DNS resolution checks, and re-encodes via `sharp` into WebP assets. |
| PDF Upload Verification | `lib/integrations.ts` | Enforces `application/pdf` MIME check, 20 MB size cap, and `%PDF-` magic-byte header verification before storing into private Supabase Storage (`sahar-prospectus`) or confined local storage. |
| Video Embed Allowlist & Consent Gate | `src/lib/advancedUtils.ts` | Restricts video embeds exclusively to validated YouTube (`youtube-nocookie.com`) and Vimeo (`player.vimeo.com`) IDs, and strips unconsented student photos, ranks, videos, and internal verification notes from public success-story payloads. |
| Schema Validation & CSV Safety | `src/lib/validation.ts` | Validates all API payloads with strict Zod schemas and neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`) in CSV exports via `sanitizeCsvCell`. |
| API Keys & Environment Separation | `.env.example` | Keeps `ADMIN_PASSCODE`, `SESSION_SECRET`, `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GOOGLE_PLACES_API_KEY` server-side only without exposing admin secrets in client bundles. |

## PoC Verification

### 1. Prospectus Path Traversal & Malformed ID Rejection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Path Traversal / Unvalidated Identifier |
| Impact | Medium |
| Affected File | `api/prospectus/download.ts:41`, `lib/integrations.ts:47` |
| Test Scenario | `GET /api/prospectus/..%2Fetc%2Fpasswd/download` and unit test `resolveLocalProspectusPath('../../etc/passwd')` |

#### How It Was Fixed
Both the Express handler and the Vercel serverless handler reject any prospectus identifier outside `/^[a-zA-Z0-9_-]{6,64}$/` before touching Supabase Storage or the local filesystem, and `resolveLocalProspectusPath` additionally verifies that the resolved path stays inside `data/prospectus/`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Encoded traversal input (`..%2Fetc%2Fpasswd`) arrives at `GET /api/prospectus/:id/download` (`api/prospectus/download.ts:41` / `server.ts`). | Input enters handler |
| 2 | `extractId` decodes the segment and checks `/^[a-zA-Z0-9_-]{6,64}$/.test(id)` (`api/prospectus/download.ts:42`). | Pattern fails immediately (`/` and `.` rejected) |
| 3 | Handler returns `400 {"error":"Invalid prospectus identifier."}` without querying Storage or touching disk (`api/prospectus/download.ts:43`). | **Handled Safely** |

#### Conclusion
**Fix Verified** — Traversal strings and malformed prospectus IDs are blocked with HTTP `400` (`null` in `resolveLocalProspectusPath`), while valid UUIDs serve a 120-second signed Supabase Storage redirect (`302`).

### 2. Unauthenticated Admin Endpoint & Forged Bearer Token Rejection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing / Bypassable Authentication Check |
| Impact | High |
| Affected File | `api/admin.ts`, `lib/serverAuth.ts` |
| Test Scenario | `GET /api/admin/overview`, `GET /api/admin/crm` (unauthenticated), and forged `Authorization: Bearer fake.token` |

#### How It Was Fixed
All admin routes require `requireAdmin` / `verifyAdminToken` before returning data or mutating state, verifying the HMAC-SHA256 signature, expiration, and server-side revocation map for either `sahar_admin_session` cookies or `Authorization: Bearer` tokens.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated or forged-token request arrives at `/api/admin/overview` or `/api/admin/crm`. | Request reaches auth guard |
| 2 | `extractAuthToken` extracts the token (or none) and `verifyAdminToken` validates signature, `exp`, and `revokedJtis` (`lib/serverAuth.ts`). | Signature verification fails |
| 3 | Route immediately responds with HTTP `401` and never queries Supabase or returns admin records. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Unauthenticated and forged-token requests consistently receive HTTP `401`, and signed-out tokens are invalidated immediately (`GET /api/admin/auth/me` returns `401` after `Sign Out`).

### 3. Success Story Public Consent Gate on Serverless Update
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Consent Enforcement on Publish Update |
| Impact | Medium |
| Affected File | `api/admin.ts:1359-1380` |
| Test Scenario | `PATCH /api/admin/success-stories/:id` attempting `published: true` without `consentName: true`, vs verified consented story (`consentName: true`) |

#### How It Was Fixed
The `PATCH /api/admin/success-stories/:id` handler loads the existing record, merges validated fields through `successStorySchema`, and explicitly rejects publishing when `consentName` is false.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Admin `PATCH` request reaches `api/admin.ts:1359`. | Handler fetches existing record |
| 2 | Merged payload is parsed via `successStorySchema.safeParse` (`api/admin.ts:1370`), then `if (wantsPublish && !d.consentName)` is evaluated (`api/admin.ts:1377`). | Unconsented publish returns HTTP `400`; consented publish stamps `verified_at`/`verified_by` and returns HTTP `200` |
| 3 | Live CRUD roundtrip confirmed `POST` (`201`), consented `PATCH` (`200`), and `DELETE` (`200`) with audit logging. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Success stories cannot transition to published state on serverless or Express unless explicit student/guardian name consent is recorded.
