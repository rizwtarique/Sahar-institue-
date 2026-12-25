# DEVELOPMENT_ROADMAP.md

## Completed
- [x] Editorial purple-and-white public website (Home, About, Courses, Faculty & Departments, Verified Results, Admissions, Gallery, Contact)
- [x] Dedicated 404 Not Found page and React ErrorBoundary
- [x] Validated Admission Enquiry pipeline (`POST /api/enquiries` on both Express and Vercel serverless)
- [x] Draft/sample content removal from all public visitor views
- [x] Verified public contact integration (`+91 7990097502`, WhatsApp, `rizwtarique4@gmail.com`)
- [x] Admin Console with `scrypt` password hashing, HMAC Bearer tokens, enquiry CRM, CSV export, courses/faculty/results/notices management, and Audit Log tab
- [x] Supabase schema migrations (`0001_initial_schema.sql` + `0002_hardening_and_audit.sql`) with RLS, `audit_logs`, `fee_records`, and indexes
- [x] Route-specific SEO metadata, `robots.txt`, `sitemap.xml`, and `EducationalOrganization` JSON-LD
- [x] GitHub Actions CI workflow (`.github/workflows/ci.yml`)

## Next Milestones
- [ ] Apply `0001` + `0002` migrations in production Supabase & rotate previously shared secret key
- [ ] Upload verified campus photographs, street address, official office hours, and Google Maps embed
- [ ] Add approved faculty profiles and consent-confirmed student results via Admin Console
- [ ] Move rate limiting to distributed storage (Redis) before high-traffic campaigns
- [ ] Re-introduce multi-role Supabase Auth + Student Portal when the institute is ready to roll out student logins
- [ ] Add Sentry error tracking & uptime monitoring for production domain
