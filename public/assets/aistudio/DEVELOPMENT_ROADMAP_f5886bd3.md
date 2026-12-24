# Development Roadmap

## Phase 0 — Discovery and assets

Tasks:
- Confirm official logo and brand spelling.
- Confirm exact institute address and map listing.
- Confirm official phone and WhatsApp number.
- Collect JEE and NEET course details.
- Collect batch schedules and fee information if approved for publication.
- Collect faculty names, subjects, qualifications, and approved photos.
- Collect verified results and publication permissions.
- Confirm who will use the admin portal and what each role can do.

Deliverable: Approved content and feature scope.

## Phase 1 — Foundation and design system

Tasks:
- Create Next.js App Router project with TypeScript.
- Configure Tailwind CSS and fonts.
- Define purple/white design tokens.
- Build buttons, cards, inputs, navigation, footer, and responsive containers.
- Add animation utilities and reduced-motion behavior.
- Establish linting and formatting.

Deliverable: Reusable responsive design system.

## Phase 2 — Public website

Tasks:
- Homepage.
- About page.
- Courses overview and JEE/NEET detail pages.
- Faculty page.
- Results page.
- Admissions page and enquiry form.
- Gallery.
- Contact page with verified location.
- SEO metadata and social sharing images.

Deliverable: Complete public-facing website.

## Phase 3 — Enquiry backend and admin MVP

Tasks:
- Supabase project and migrations.
- Secure enquiry submission endpoint.
- Server-side validation and spam controls.
- Admin authentication and role checks.
- Enquiry list, filters, detail view, status updates, and notes.
- Optional email notifications.
- WhatsApp click-to-chat.

Deliverable: Working admissions workflow.

## Phase 4 — Student portal

Tasks:
- Student account provisioning.
- Student dashboard.
- Attendance view.
- Test results view.
- Assignments and notices.
- Student-specific RLS policies.
- Responsive and accessibility testing.

Deliverable: Secure student portal MVP.

## Phase 5 — Quality and launch

Tasks:
- Test mobile, tablet, and desktop.
- Test keyboard navigation and reduced motion.
- Test all role permissions.
- Optimize images and page performance.
- Configure production environment variables.
- Configure domain and HTTPS.
- Verify analytics and privacy notices if used.
- Set up backups and error monitoring.
- Obtain institute approval for all published content.

Deliverable: Production-ready deployment.

## Definition of done

A feature is complete when:
- Its intended user can complete the task.
- It works on mobile and desktop.
- Loading, empty, success, and error states exist.
- Inputs are validated.
- Permissions are enforced server-side.
- It has been tested with the correct user role.
- It contains no fabricated content or credentials.
