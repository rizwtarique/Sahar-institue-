# SAHAR INSTITUTE — Project Documentation

A modern, mobile-first website and portal system for **SAHAR INSTITUTE**, an offline JEE and NEET coaching institute located in **Batla House, Okhla, Delhi**.

## Product direction

- **Brand:** SAHAR INSTITUTE
- **Audience:** JEE and NEET aspirants, students, and parents
- **Mode:** Offline classroom coaching
- **Visual identity:** Bold purple and white
- **Experience:** Direct copywriting, clear calls to action, polished layouts, and seamless, restrained animations
- **Primary conversion:** Admission enquiries
- **Future-facing features:** Student portal and admin dashboard

> Important: The institute's actual courses, batch timings, faculty details, contact information, results, fees, testimonials, and address should be supplied and verified by the institute. Do not publish invented claims, rankings, qualifications, or student results.

## Documentation index

| File | Purpose |
|---|---|
| `ARCHITECTURE.md` | System architecture and technical decisions |
| `APP_FLOW.md` | Visitor, applicant, student, and admin journeys |
| `DESIGN_SYSTEM.md` | Colors, typography, components, animation rules |
| `ROUTES_AND_FEATURES.md` | Page map and feature requirements |
| `DATABASE_SCHEMA.md` | Proposed Supabase data model |
| `SECURITY.md` | Authentication, authorization, and data protection |
| `DEVELOPMENT_ROADMAP.md` | Phases, milestones, and definition of done |
| `CONTENT_CHECKLIST.md` | Real content and assets needed from the institute |
| `.env.example` | Environment variable template |

## Suggested implementation stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- Framer Motion
- Supabase Auth, Postgres, and Storage
- Vercel deployment

## Getting started

1. Confirm the institute's logo, contact details, courses, faculty, and approved results.
2. Create a Next.js application with TypeScript and Tailwind CSS.
3. Implement the public website first using mock content clearly marked as placeholder.
4. Connect the admission enquiry form to Supabase.
5. Build protected admin and student portals.
6. Test responsive behavior, accessibility, permissions, and form handling before launch.

## Suggested initial commands

```bash
npx create-next-app@latest sahar-institute --typescript --tailwind --eslint --app
cd sahar-institute
npm install framer-motion @supabase/supabase-js @supabase/ssr lucide-react
```

These commands are a starting point; confirm package versions and the current Next.js setup guidance when implementing.
