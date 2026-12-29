# SAHAR INSTITUTE — "DAWN" Visual Transformation Progress

> Tracker for the **DAWN (v2)** visual and UX overhaul across the public website and Admin, Faculty, and Student portals.
> **Rule:** Never break database schemas, RLS policies, API contracts, routes, validation, CBT scoring/timing, Google Drive links, or QR report cards. Never fabricate data.

---

## Phase Checklist

- [x] **Phase 1 — Audit**: Complete inventory of routes, roles, components, API endpoints, dependencies, working baseline, visual gaps, and data observations.
- [x] **Phase 2 — Design Preview**: Light/Dark/System tokens & blocking theme script, core UI primitives library (`DawnUI.tsx`), Homepage Hero + Header, and Admin Overview Dashboard in both Light & Dark themes.
- [x] **Phase 3 — Public Website**: Full Dawn overhaul across Header/Footer, Homepage narrative (Hero -> Notice Ticker -> Achievers -> Courses -> Why SAHAR -> Methodology -> Student Journey -> Faculty -> Reviews -> Prospectus -> FAQs -> Enquiry), Courses, JEE/NEET, Faculty, Results, Success Stories, Admissions, Gallery, Contact, Verify Result, 404.
- [x] **Phase 4 — Admin Portal**: Split-screen Dawn login, collapsible sidebar + 4-item mobile bottom bar, "Needs attention today" command centre, and all 24 admin sections themed in Light & Dark.
- [x] **Phase 5 — Faculty Portal**: Dawn login, collapsible sidebar + mobile nav, Overview, Classroom Mode attendance (`min-h-[48px]` touch targets), timetable, assignments/evaluation, CBT authoring & marks entry, notices, profile.
- [x] **Phase 6 — Student Portal**: Dawn login, collapsible sidebar + mobile nav, Overview ("Today at SAHAR"), classes, attendance ring/table, materials, assignments, distraction-free CBT Runner & Review, results, printable Light-forced QR report cards, fees, notices, profile.
- [x] **Phase 7 — Responsive, Accessibility & Performance**: Mobile (`375px`–`390px`) & desktop (`1440px`) checks, keyboard/focus traps, ARIA, contrast verification (including black-on-yellow rule), `prefers-reduced-motion`, `@media print`.
- [x] **Phase 8 — Testing & Final Sign-off**: Unit tests (`npm test` — 83/83 passing), `tsc --noEmit`, `vite build`, and live Playwright browser verification (Light + Dark + Mobile, zero console errors, zero horizontal overflow).

---

## Phase 1 Audit Inventory

### 1. Environment & Repository Status
- **Git status**: Workspace is **not a git repository** (`fatal: not a git repository`). No branch `dawn-redesign` exists yet. Tracking milestones in `REDESIGN_PROGRESS.md` until git is initialized or confirmed.
- **Tech Stack & Dependencies (`package.json`)**:
  - Frontend: `react` `^19.0.1`, `react-dom` `^19.0.1`, `vite` `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`, `tailwindcss` `^4.3.3` (`@tailwindcss/vite`), `framer-motion` `^15.0.3`, `lucide-react` `^0.546.0`, `recharts` `^3.11.3`.
  - Backend / Validation / Media / PDF: `express` `^4.21.2`, `@supabase/supabase-js` `^2.121.0`, `zod` `^4.6.7`, `sharp` `^0.35.6`, `pdf-lib` `^1.17.1`, `qrcode` `^1.5.4`, `@google/genai` `^2.4.0`, `dotenv` `^17.2.3`.
  - Tooling: `typescript` `^7.0.2`, `tsx` `^4.21.0`, `esbuild` `^0.25.0`.
- **Migrations**: `0001_initial_schema.sql` through `0015_student_achievers_showcase.sql` present in `supabase/migrations/`.
- **Test & Build Baseline (Verified Pre-DAWN)**:
  - `npm test`: **83 / 83 tests passing** across 14 suites (`tsx --test`).
  - `npm run lint` (`tsc --noEmit`): passes cleanly.
  - Live `GET /api/health`: `{ ok: true, supabaseConfigured: true }`.

---

### 2. Roles & Access Control
| Role | Auth Mechanism | Session Storage | Workspace |
|---|---|---|---|
| **Public Visitor** | Unauthenticated (`anon`) | None | Public pages + `/verify/result/:token` + public enquiry/counselling submission |
| **Admin** | Passcode or Supabase Auth email/password + CAPTCHA | HttpOnly cookie + optional Bearer token in React memory (`never localStorage`) | `/admin`, `/admin/login`, `/admin/dashboard` (24 internal tabs) |
| **Faculty** | Admin-provisioned account via Supabase Auth + CAPTCHA + forced initial password change | React memory Bearer token | `/faculty/login`, `/faculty/dashboard` + 11 section routes |
| **Student** | Admin-provisioned account via Supabase Auth + CAPTCHA + forced initial password change | React memory Bearer token | `/student`, `/student/login`, `/student/dashboard` + 10 section routes |

---

### 3. Routes Inventory (`src/lib/routes.ts` & `src/App.tsx`)

#### Public Routes (12 patterns)
- `/` -> `HomePage`
- `/about` -> `AboutPage` (`SecondaryPages.tsx`)
- `/courses` -> `CoursesPage` (`initialProgram="ALL"`)
- `/courses/jee` -> `CoursesPage` (`initialProgram="JEE"`)
- `/courses/neet` -> `CoursesPage` (`initialProgram="NEET"`)
- `/faculty` -> `FacultyPage`
- `/results` -> `ResultsPage` (supports `?highlight=<id>` / deep-link selection)
- `/success-stories` -> `SuccessStoriesPage`
- `/admissions` -> `AdmissionsPage` (`SecondaryPages.tsx`)
- `/gallery` -> `GalleryPage` (`SecondaryPages.tsx`)
- `/contact` -> `ContactPage` (`SecondaryPages.tsx`)
- `/verify/result/:token` -> `VerifyResultPage` (lazy-loaded QR verification)
- Unknown routes -> `NotFoundPage` *(Note: `/notices` is not a registered public route currently and renders 404).*

#### Admin Portal Routes (3 routes, 24 in-app tabs)
- `/admin`, `/admin/login`, `/admin/dashboard` -> `AdminDashboardPage` (lazy-loaded)
- **24 Admin Tabs**: `overview`, `users`, `academics`, `timetables`, `attendance`, `materials`, `assignments`, `examinations`, `report_cards`, `fees`, `enquiries`, `appointments`, `stories`, `faculty`, `faculty_videos`, `achievers`, `results`, `notices`, `courses`, `prospectus`, `reviews`, `analytics`, `settings`, `audit`.

#### Faculty Portal Routes (13 routes)
- `/faculty/login`, `/faculty/dashboard`, `/faculty/profile`, `/faculty/batches`, `/faculty/students`, `/faculty/timetable`, `/faculty/attendance`, `/faculty/materials`, `/faculty/assignments`, `/faculty/evaluation`, `/faculty/tests`, `/faculty/results`, `/faculty/notices` -> `FacultyPortalPage` (lazy-loaded).

#### Student Portal Routes (13 routes)
- `/student`, `/student/login`, `/student/dashboard`, `/student/profile`, `/student/classes`, `/student/attendance`, `/student/materials`, `/student/assignments`, `/student/tests`, `/student/results`, `/student/report-cards`, `/student/fees`, `/student/notices` -> `StudentPortalPage` (lazy-loaded).

---

### 4. Components Inventory (`src/components/` & `src/pages/`)

| Group | Files |
|---|---|
| **Layout** | `SiteHeader.tsx`, `SiteFooter.tsx` |
| **UI Primitives** | `Primitives.tsx` (`BrandMark`, `SafeImage`, `RevealSection`, `SectionHeading`, `FilterTabs`), `ErrorBoundary.tsx`, `OptimizedImage.tsx`, `LazyVideoEmbed.tsx` |
| **Public Sections** | `StudentAchieversShowcase.tsx`, `ProspectusBanner.tsx`, `GoogleReviewsSection.tsx`, `HomeFaqSection.tsx` |
| **Forms** | `AdmissionEnquiryForm.tsx`, `CounsellingBookingForm.tsx` |
| **Portal Shared & Role Panels** | `PortalLoginCard.tsx`, `ForcePasswordChangeCard.tsx`, `FacultyAttendancePanel.tsx`, `FacultyMaterialsPanel.tsx`, `FacultyAssignmentsPanel.tsx`, `FacultyTestsPanel.tsx`, `StudentAttendancePanel.tsx`, `StudentMaterialsPanel.tsx`, `StudentAssignmentsPanel.tsx`, `StudentTestsPanel.tsx`, `StudentResultsPanel` (in `StudentPortalPage.tsx`), `StudentReportCardsPanel.tsx`, `StudentFeesPanel.tsx` |
| **Admin Modules (21 files)** | `AdminCaptcha.tsx`, `ConfirmDialog.tsx`, `MediaUploader.tsx`, `AdminUsersManager.tsx`, `AdminAcademicsManager.tsx`, `AdminAttendanceManager.tsx`, `AdminMaterialsManager.tsx`, `AdminAssignmentsManager.tsx`, `AdminExamsManager.tsx`, `AdminReportCardsManager.tsx`, `AdminFeesManager.tsx`, `EnquiriesManager.tsx`, `AppointmentsManager.tsx`, `FacultyManager.tsx`, `FacultyVideosManager.tsx`, `StudentAchieversManager.tsx`, `ResultsManager.tsx`, `SuccessStoriesManager.tsx`, `GrowthToolsPanel.tsx`, `AnalyticsPanel.tsx`, `InstituteAnalyticsPanel.tsx` |
| **Pages (11 files)** | `HomePage.tsx`, `CoursesPage.tsx`, `FacultyPage.tsx`, `ResultsPage.tsx`, `SuccessStoriesPage.tsx`, `SecondaryPages.tsx`, `VerifyResultPage.tsx`, `NotFoundPage.tsx`, `AdminDashboardPage.tsx`, `FacultyPortalPage.tsx`, `StudentPortalPage.tsx` |

---

### 5. API & Backend Inventory (`server.ts`, `api/*.ts`, `lib/*.ts`, `src/lib/api.ts`, `src/lib/portalApi.ts`)

- **Vercel Functions (`/api`)**: `health.ts`, `public/site.ts`, `public/extras.ts`, `enquiries.ts`, `prospectus/download.ts`, `admin.ts`, `faculty.ts`, `student.ts`.
- **Public API**:
  - `GET /api/health`
  - `GET /api/public/site` (courses, faculty, results, notices)
  - `GET /api/public/extras` (successStories, prospectus, googleReviews)
  - `GET /api/prospectus/:id/download`
  - `GET /api/verify/result/:token`
  - `POST /api/enquiries`
  - `POST /api/public/appointments`
  - `GET /api/media/:folder/:id/:file`
- **Admin API (`/api/admin/*`)**:
  - Auth: `GET /auth/captcha`, `GET /auth/status`, `GET /auth/me`, `POST /auth/setup`, `POST /auth/login`, `POST /auth/logout`
  - Core & CMS: `GET /overview`, `GET /audit-logs`, `POST /media/upload`, `POST /media/import-url`, `DELETE /media`, enquiries CRUD, courses CRUD, faculty CRUD, results CRUD, notices CRUD, `GET /crm`, `GET /analytics`, `GET /institute-analytics`, appointments CRUD, success-stories CRUD, prospectuses CRUD, `POST /google-reviews/refresh`, `PATCH /settings`
  - Academic Modules: `/users/*`, `/academics/*` (sessions, subjects, classrooms, batches, enrollments, assignments, timetable, notices), `/attendance/*`, `/materials/*`, `/assignments/*`, `/exams/*`, `/report-cards/*` (finalize, issue, revoke, PDF download), `/fees/*` (structures, accounts, payments).
- **Faculty API (`/api/faculty/*`)**:
  - Auth: `captcha`, `login`, `status`, `me`, `logout`, `change-password`
  - Modules: `GET /overview`, `GET /batches`, `GET /students`, `GET /timetable`, `GET|POST /attendance`, `/materials`, `/assignments`, `POST /evaluation`, `GET /assignments/submissions/:id/file`, `/tests` & templates & questions, `GET|POST /results`, `GET /notices`.
- **Student API (`/api/student/*`)**:
  - Auth: `captcha`, `login`, `status`, `me`, `logout`, `change-password`
  - Modules: `GET /overview`, `GET /classes`, `GET /notices`, `GET /attendance`, `GET /materials`, `GET /assignments`, `POST /assignments/submit`, `GET /assignments/submissions/:id/file`, `GET /tests`, `POST /tests/:id/start`, `POST /tests/:id/answer`, `POST /tests/:id/submit`, `GET /tests/:id/review`, `GET /results`, `GET /report-cards`, `GET /report-cards/:id/download` (PDF), `GET /fees`.

---

### 6. Findings: What Works vs Visual / Technical Gaps & Data Status

#### What Already Works
- All 83 unit tests pass (`validation`, `security`, `serverAuth`, `academicValidation`, `attendanceValidation`, `materialsValidation`, `assignmentsValidation`, `examsValidation`, `phase89Validation`, `reportCardsService`, `mediaService`, `integrations`, `portalValidation`, `advancedUtils`).
- TypeScript typecheck (`tsc --noEmit`) passes cleanly.
- Express + Supabase + RBAC + CAPTCHA + CBT server-timer + Google Drive validation + QR Report Card PDF + Fee ledger all function end-to-end.
- Zero `localStorage` usage for portal session tokens (tokens stay strictly in React memory).

#### Visual / UX Gaps to Transform in Phases 2–7 ("DAWN" Specification)
1. **No Theme System (Light / Dark / System)**: `index.html` hardcodes `<body class="bg-white text-[#171321]">`, `<meta name="theme-color" content="#5420B8">`, and has no blocking anti-flash theme script. `src/index.css` uses legacy purple variables and has no `@custom-variant dark (&:where(.dark, .dark *));` or `@media print` clean-light print overrides.
2. **Legacy Purple Palette Across 55+ Source Files**: ~3,900 hardcoded `#...` color occurrences in `src/` (`#5420B8`, `#7C3AED`, `#F7F3FF`, `#EDE5FF`, `#171321`, `#E8E3EF`, `#B42318`). Must be replaced cleanly with semantic CSS variable tokens (`--bg`, `--surface`, `--surface-raised`, `--border`, `--text`, `--text-muted`, `--sun-500`, `--sun-300`, `--sun-600`, `--flare-600`, `--flare-400`, etc.).
3. **Typography Mismatch**: `index.html` & `src/index.css` currently load `DM Sans` for body copy instead of `Inter` (400–600) paired with `Plus Jakarta Sans` (700–800) and `JetBrains Mono` / `tabular-nums`.
4. **Missing Core UI Primitives Library**: `src/components/ui/Primitives.tsx` has only 5 helpers; needs a full modular Light+Dark component system (`Button`, `IconButton`, `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`, `Switch`, `DatePicker`, `FileUpload`, `Card`, `StatTile`, `Table`, `DataList`, `Tabs`, `Badge`, `Avatar`, `Modal`, `Drawer`, `Dropdown`, `Tooltip`, `Toast`, `ConfirmDialog`, `Breadcrumbs`, `Pagination`, `SearchBar`, `FilterBar`, `Skeleton`, `EmptyState`, `ErrorState`, `PageHeader`, `HorizonDivider`, `DawnBackground`, `ThemeToggle`).
5. **Homepage Layout & DAWN Identity Gaps**:
   - Currently mounts `StudentAchieversShowcase` *above* the Hero instead of opening with the DAWN Hero (`Horizon Line` + half-sun + rays + arch campus photo + batch quick-jump + enquiry/WhatsApp actions -> Notice Ticker -> Achievers -> Interactive Courses -> Asymmetric "Why SAHAR" -> Methodology -> Scroll-driven Student Journey -> Faculty -> Reviews -> Prospectus -> FAQs -> Enquiry -> Giant `"SAHAR"` Sunrise Footer).
6. **Portal Navigation & Login Gaps**:
   - Admin, Faculty, and Student workspaces lack collapsible desktop sidebars, 4-item mobile bottom bars + More drawer, and DAWN split-screen login screens with password visibility toggle.
   - Recharts charts (`AnalyticsPanel.tsx`, `InstituteAnalyticsPanel.tsx`) use legacy purple strokes/fills and need theme-aware Dawn chart tokens.

#### Live Database & Content Audit (Honest Observations — No Fake Data)
- **Live Supabase Content Returned Today**:
  - `courses`: 1 published JEE entry (`name: "fgh"` — test placeholder entered previously in DB; no published NEET course in live DB).
  - `faculty`: 4 published faculty (`Anees Ahmad`, `Sanjay Sir`, `Ayubi Sir`, `Asim Sir`).
  - `results`: 2 published JEE 2026 records (`dazda`, `xcvbn` — test placeholders without `0015` story fields).
  - `notices`: 3 published notices (`asdfghj tarqiue`, `fgh`, `sdfg` — test placeholders).
  - `successStories`: `0` published records in live DB.
  - `prospectus`: 1 published PDF (`SAHAR Institute Prospectus 2026-27`, ~317 KB).
  - `googleReviews`: configured (`true`), live reviews depend on API response.
- **Public `/notices` Route Gap**: `/notices` is not currently registered in `src/lib/routes.ts` and falls back to `NotFoundPage`. Needs explicit user decision before adding a new public route.
