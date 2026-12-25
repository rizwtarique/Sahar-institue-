# TESTING.md

## Current Automated Tests
- **Command:** `npm test` (uses Node's built-in `node:test` runner via `tsx`)
- **Type Check:** `npm run lint` (`tsc --noEmit`)
- **Production Build:** `npm run build` (`vite build`)
- **Suite (`src/lib/validation.test.ts`):**
  - Enquiry Zod schema valid/invalid payloads (phone format, consent enforcement)
  - Honeypot spam trap detection
  - Result permission gating (`permissionConfirmed` required to publish)
  - Enquiry funnel statistics math
  - Attendance rate & test summary calculations
  - CSV formula-injection neutralization
  - URL scheme safety & WhatsApp country-code normalization
  - Route table matching, unknown-route 404 detection, and `noindex` SEO metadata

## Manual / Browser E2E Checks Performed
- Valid admission enquiry submission displays confirmation card with reference ID and clears errors.
- Unknown path (`/this-page-does-not-exist`) renders the dedicated 404 page with navigation back to Home/Courses/Contact.
- Public pages (`/`, `/courses`, `/faculty`, `/results`, `/gallery`, `/contact`) contain zero draft/sample profiles, zero sample result cards, and zero placeholder env strings.
- Contact links resolve cleanly (`tel:+917990097502`, `mailto:rizwtarique4@gmail.com`, `https://wa.me/917990097502`).
- Zero browser console errors or warnings.

## Planned Future Testing
- Persistent Playwright test suite (`tests/e2e/`) wired into GitHub Actions
- Automated Supabase RLS policy integration tests against a staging project
