# SAHAR INSTITUTE

**Modern offline JEE & NEET coaching institute platform, admission enquiry pipeline, student portal, and admin dashboard — built for Batla House, Okhla, Delhi.**

[![React](https://img.shields.io/badge/React-19-5420B8?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Framer Motion](https://img.shields.io/badge/Framer_Motion-15-0055FF?style=flat-square)](https://www.framer.com/motion/)
[![Deploy with Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com)

---

## Overview

**SAHAR INSTITUTE** combines a high-conversion public marketing website inspired by leading Indian coaching institutions with a working admissions pipeline, a private student workspace, and a role-protected admin console.

| Layer | Purpose |
| --- | --- |
| **Public Website** | Bold purple-and-white editorial showcase for IIT-JEE, NEET-UG, and Foundation offline classroom programs in Batla House, Okhla, Delhi. |
| **Enquiry Pipeline** | Client + server Zod validation, Indian mobile number formatting, honeypot spam trap, IP rate limiting, and optional WhatsApp click-to-chat handoff. |
| **Student Portal** | Private workspace for enrolled students to inspect their attendance log, test results, DPPs/assignments, notices, and profile preferences — plus a read-only illustrative preview mode. |
| **Admin Dashboard** | First-run password claim (`scrypt` hashed), enquiry CRM with search/status filters/internal notes/formula-safe CSV export, student account provisioning, course & faculty publishing, notices, and permission-gated result publishing. |
| **Production Database Ready** | Includes a complete PostgreSQL + Row Level Security (RLS) migration in `supabase/migrations/0001_initial_schema.sql` for upgrading from the built-in local JSON store to Supabase. |

---

## Architecture

```mermaid
flowchart TD
    V[Public Visitor] --> UI[React + Vite + Tailwind v4 SPA]
    S[Enrolled Student] --> UI
    A[Institute Admin] --> UI

    UI --> API[Express REST API /api/*]
    API --> VAL[Shared Zod Validation]
    API --> AUTH[scrypt Hashing + HMAC Bearer Sessions]
    API --> STORE[(Atomic Local JSON Store)]

    API -.->|Production Upgrade| SUPA[(Supabase Postgres + RLS)]
    UI -.->|Optional Click-to-Chat| WA[WhatsApp]
```

---

## Key Features & Routes

### Public Website
| Route | Description |
| --- | --- |
| `/` | Editorial split hero, 4-track quick strip, asymmetric program bento, dark teaching-methodology section with test cycle SVG, campus spotlight, faculty preview, filterable results, FAQ accordion, and embedded admission enquiry form. |
| `/courses`, `/courses/jee`, `/courses/neet`, `/courses/foundation` | Track-specific syllabus cards, weekly load, draft batch schedules, and contextual pre-filled enquiry forms. |
| `/faculty` | Filterable subject specialist directory with accessible keyboard-dismissible detail modal. |
| `/results` | Permission-first student achievement showcase filtered by `All`, `JEE`, and `NEET`. |
| `/admissions` | 4-step enrollment flow, validated enquiry form, and FAQs. |
| `/gallery` | Campus visual showcase with interactive lightbox viewer. |
| `/about` | Offline classroom philosophy and teaching pillars. |
| `/contact` | Environment-configured campus phone, email, WhatsApp handoff, office hours, and enquiry form. |
| `/portals` | Unified gateway to the Student Portal and Admin Dashboard. |

### Protected Portals
| Route | Capabilities |
| --- | --- |
| `/student/login` & `/student/dashboard` | `scrypt`-verified login using Admission Number + password, **read-only illustrative preview mode**, Overview KPI cards, Score progression bars, filterable Attendance log, Test results breakdown, Assignments/DPPs, Notices, and own-profile preference edits. |
| `/admin/login` & `/admin/dashboard` | One-time first-run admin password setup (or `ADMIN_PASSCODE` env override), Overview funnel metrics, Enquiries CRM (search, status filter, status updates, internal notes, delete, CSV export), Student account provisioning, Courses, Faculty, Permission-gated Results, and Notices management. |

---

## Visual Design System

Built around crisp whitespace, disciplined typography, and a bold violet identity:

- **Primary Brand:** `#5420B8` (`brand-700`), `#6D28D9` (`brand-600`), `#7C3AED` (`brand-500`)
- **Surfaces:** `#FFFFFF` canvas, `#FAF8FE` & `#F7F3FF` soft lavender tints, `#171321` dark contrast methodology section
- **Typography:** `Plus Jakarta Sans` (display headings), `DM Sans` (body prose), `JetBrains Mono` (`tabular-nums` for dates, scores, admission numbers, and tables)
- **Motion:** Purposeful `framer-motion` transitions wrapped in `<MotionConfig reducedMotion="user">` respecting user accessibility preferences

---

## Security & Privacy Highlights

- **No hardcoded secrets or default passwords:** All secrets live in server-side environment variables. On first run with `ADMIN_PASSCODE` unset, `/admin/login` renders a one-time password claim screen that hashes the chosen password with `crypto.scryptSync` and locks permanently.
- **In-memory session tokens:** Bearer tokens are HMAC-SHA256 signed with constant-time verification and kept strictly in React memory (never persisted in `localStorage` or `sessionStorage`).
- **Student record isolation:** Authenticated `/api/student/me` queries strictly scope attendance, test scores, and profile updates to the signed-in `studentId`.
- **Enquiry spam protection:** Server-side `zod` validation, hidden honeypot trap, and per-IP sliding-window rate limiting on `POST /api/enquiries`.
- **Permission-gated results:** Both the Express API and the Supabase PostgreSQL migration enforce `permission_confirmed = true` before a result can be published.
- **Formula-safe CSV export:** Admin CSV exports neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`).
- **Safe URL handling:** WhatsApp links and dynamic URLs reject unsafe schemes (`javascript:`, `data:`).

---

## Content Integrity Notice

Before going live with students and parents, replace all clearly labeled **sample / draft** seed items with verified institute information:

- [ ] Official street address & Google Maps listing in Batla House, Okhla, Delhi
- [ ] Official phone number (`VITE_INSTITUTE_PHONE`), WhatsApp (`VITE_WHATSAPP_NUMBER`), and email (`VITE_INSTITUTE_EMAIL`)
- [ ] Verified JEE, NEET, and Foundation batch schedules and start dates
- [ ] Approved faculty display names, qualifications, experience, and portraits
- [ ] Verified student ranks/scores with written student/guardian permission
- [ ] Real classroom and campus reception photographs

---

## Local Development

### Prerequisites
- Node.js 20+ (22+ recommended)
- npm 10+

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/sahar-institute.git
cd sahar-institute

# 2. Install dependencies
npm install

# 3. Copy environment template
cp .env.example .env

# 4. Run unit tests (validation, analytics math, CSV & URL safety)
npm test

# 5. Start full-stack dev server (Express API + Vite middleware on port 3000)
npm run dev
```

Visit `http://localhost:3000`.

### Available Scripts

| Command | Action |
| --- | --- |
| `npm run dev` | Starts Express API + Vite dev middleware on `http://localhost:3000` |
| `npm run build` | Builds optimized production frontend bundle into `dist/` |
| `npm start` | Starts production Node server |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm test` | Runs fast `node:test` unit tests via `tsx` |

---

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env` or secrets to GitHub):

| Variable | Scope | Description |
| --- | --- | --- |
| `APP_URL` | Server | Public URL of the deployed site |
| `ADMIN_PASSCODE` | Server | Optional override password for `/admin/login` (if unset, first-run claim UI runs once) |
| `VITE_INSTITUTE_PHONE` | Client | Verified public phone number displayed on Contact page |
| `VITE_WHATSAPP_NUMBER` | Client | Verified WhatsApp number with country code (digits only, e.g. `9198XXXXXXXX`) |
| `VITE_INSTITUTE_EMAIL` | Client | Verified public admissions email |
| `VITE_SUPABASE_URL` | Client | Optional Supabase project URL when connecting Postgres |
| `VITE_SUPABASE_ANON_KEY` | Client | Optional Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Optional Supabase service-role key (server-side only!) |

---

## GitHub & Vercel Deployment Guide

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "feat: initial SAHAR INSTITUTE web platform"
git branch -M main
git remote add origin https://github.com/<your-username>/sahar-institute.git
git push -u origin main
```

### 2. Deploy to Vercel

1. Log in to [Vercel](https://vercel.com) and click **Add New → Project**.
2. Import your `sahar-institute` GitHub repository.
3. Vercel automatically detects `vercel.json` (`framework: vite`, `buildCommand: npm run build`, `outputDirectory: dist`, SPA route rewrites, and security headers).
4. Add your `VITE_*` environment variables under **Project Settings → Environment Variables**.
5. Click **Deploy**.

> **Note on Persistent Data on Vercel:**
> Static Vite deployments on Vercel serve the complete public site immediately. For live cloud-persisted admission enquiries, student accounts, and admin management on serverless Vercel deployments, connect **Supabase** by applying `supabase/migrations/0001_initial_schema.sql` in the Supabase SQL Editor (or deploy `server.ts` on a persistent Node host such as Cloud Run / Railway / Render).

---

## Project Structure

```text
sahar-institute/
├── server.ts                         # Express API + scrypt/HMAC auth + Vite middleware
├── vercel.json                       # Vercel SPA rewrites & HTTP security headers
├── .env.example                      # Safe environment variable template
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql   # Production PostgreSQL schema with RLS policies
└── src/
    ├── App.tsx                       # SPA router, MotionConfig, in-memory sessions
    ├── index.css                     # Tailwind v4 design tokens & reduced-motion CSS
    ├── lib/
    │   ├── types.ts                  # Shared domain types
    │   ├── validation.ts             # Zod schemas, analytics math, CSV & URL safety
    │   ├── validation.test.ts        # node:test unit tests
    │   ├── api.ts                    # Typed API client
    │   ├── config.ts                 # Public env config
    │   └── seedData.ts               # Clearly marked draft/sample preview records
    ├── components/
    │   ├── ui/Primitives.tsx         # BrandMark, SafeImage, RevealSection, FilterTabs
    │   ├── layout/SiteHeader.tsx     # Sticky 3-zone top navigation bar
    │   ├── layout/SiteFooter.tsx     # Editorial footer & integrity notice
    │   └── forms/AdmissionEnquiryForm.tsx
    └── pages/
        ├── HomePage.tsx
        ├── CoursesPage.tsx
        ├── FacultyPage.tsx
        ├── ResultsPage.tsx
        ├── SecondaryPages.tsx        # About, Admissions, Gallery, Contact, Portals Hub
        ├── StudentPortalPage.tsx
        └── AdminDashboardPage.tsx
```

---

## License

Private project prepared for **SAHAR INSTITUTE**, Batla House, Okhla, Delhi. Update licensing terms before open-sourcing.
