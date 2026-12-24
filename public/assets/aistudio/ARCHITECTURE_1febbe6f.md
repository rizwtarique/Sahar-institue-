# System Architecture

## 1. Goals

Build a maintainable, secure, responsive web application for SAHAR INSTITUTE with:

1. A public marketing website.
2. An admission enquiry pipeline.
3. A protected admin dashboard.
4. A protected student portal.
5. A shared design system and content model.

The first release should prioritize the public website and enquiry workflow. Student-facing academic features can be introduced after the institute confirms its operational process and data requirements.

## 2. High-level architecture

```mermaid
flowchart TD
    V[Public visitor] --> WEB[Next.js public website]
    A[Institute admin] --> ADMIN[Protected admin portal]
    S[Enrolled student] --> STUDENT[Protected student portal]

    WEB --> SERVER[Next.js server actions / route handlers]
    ADMIN --> SERVER
    STUDENT --> SERVER

    SERVER --> AUTH[Supabase Auth]
    SERVER --> DB[(Supabase Postgres)]
    SERVER --> STORAGE[Supabase Storage]

    WEB --> WA[WhatsApp click-to-chat]
    SERVER --> NOTIFY[Optional email / notification provider]
```

## 3. Application layers

### Presentation layer
- Next.js App Router pages and layouts.
- Reusable UI components.
- Tailwind CSS styling.
- Framer Motion for purposeful transitions.
- Responsive navigation and accessible forms.

### Application layer
- Server Components for data-driven pages where appropriate.
- Client Components only where interaction or browser state is needed.
- Server Actions or Route Handlers for validated mutations.
- Shared validation schemas for form inputs.
- Role checks on the server for every protected operation.

### Data layer
- Supabase Postgres for enquiries, profiles, courses, batches, notices, attendance, assignments, and results.
- Supabase Auth for identity.
- Supabase Storage for approved institute images and student documents, with private buckets for sensitive files.

## 4. Suggested folder structure

```text
sahar-institute/
├── public/
│   ├── images/
│   ├── brand/
│   └── icons/
├── src/
│   ├── app/
│   │   ├── (marketing)/
│   │   │   ├── page.tsx
│   │   │   ├── about/
│   │   │   ├── courses/
│   │   │   ├── faculty/
│   │   │   ├── results/
│   │   │   ├── admissions/
│   │   │   ├── gallery/
│   │   │   └── contact/
│   │   ├── (auth)/
│   │   │   ├── student/login/
│   │   │   └── admin/login/
│   │   ├── student/
│   │   │   └── dashboard/
│   │   ├── admin/
│   │   │   └── dashboard/
│   │   ├── api/
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   ├── marketing/
│   │   ├── forms/
│   │   ├── admin/
│   │   └── student/
│   ├── lib/
│   │   ├── supabase/
│   │   ├── validation/
│   │   ├── auth/
│   │   └── utils/
│   ├── features/
│   │   ├── enquiries/
│   │   ├── courses/
│   │   ├── faculty/
│   │   ├── students/
│   │   └── results/
│   ├── types/
│   └── config/
├── supabase/
│   ├── migrations/
│   └── seed.sql
├── docs/
├── .env.example
└── README.md
```

## 5. Rendering and data-fetching guidance

- Prefer Server Components for public content and initial page rendering.
- Use Client Components for menus, filters, forms, tabs, and animated interactions.
- Never expose the Supabase service-role key in browser code.
- Validate all incoming data on the server.
- Keep public data separate from private student records.
- Paginate admin lists rather than loading every record.
- Use loading, empty, success, and error states for every data-driven screen.

## 6. Integrations

### Supabase
- Authentication and session management.
- Relational data.
- Row Level Security (RLS).
- Image and document storage.

### WhatsApp
Use a click-to-chat link with the institute's verified WhatsApp number. Prefill a short enquiry message. A WhatsApp link does not itself store an enquiry in the database; submit the enquiry form separately if tracking is required.

### Maps
Embed a verified map location only after the institute confirms its exact address or Google Maps listing.

## 7. Environments

- Local development
- Preview deployment
- Production

Use separate Supabase projects or carefully separated environments for preview and production. Apply database migrations through version control.
