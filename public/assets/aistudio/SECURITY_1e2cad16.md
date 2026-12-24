# Security and Privacy Requirements

## Authentication
- Use Supabase Auth with secure session handling.
- Protect admin and student route groups on the server.
- Do not rely only on hiding navigation links or client-side redirects.
- Provide a secure password reset process.
- Avoid shared accounts.

## Authorization
- Use least-privilege roles: admin, faculty, student.
- Enforce permissions in server code and Supabase RLS.
- Students can read only their own attendance, results, assignments, and profile.
- Faculty can access only assigned academic data.
- Only authorized admins can manage admissions and publish public content.
- Users cannot grant themselves admin or faculty privileges.

## Secrets
- Never expose service-role keys, database passwords, or private API keys in client-side code.
- Keep secrets in environment variables.
- Commit `.env.example`, never `.env.local`.
- Rotate any secret accidentally exposed in source control.

## Enquiry form
- Validate all fields on the server.
- Apply rate limiting and bot/spam protection.
- Collect only information needed to respond to the enquiry.
- Record contact consent.
- Restrict access to enquiry records.
- Avoid placing phone numbers or personal details in public URLs or logs.

## Student privacy
- Treat student identity, attendance, marks, and documents as private.
- Use private storage buckets for sensitive files.
- Use signed URLs with short expiry where appropriate.
- Obtain appropriate permission before publishing student names, photographs, ranks, or testimonials.
- Define a retention and deletion process with the institute.

## Operational security
- Keep dependencies updated.
- Review database policies before production.
- Use HTTPS.
- Back up production data.
- Test authorization using separate admin, faculty, student, and anonymous accounts.
- Log important administrative actions without logging passwords or unnecessary personal data.

## Pre-launch security tests
- Anonymous visitor cannot access admin pages or private records.
- Student A cannot access Student B's data.
- Student cannot change their own role.
- Faculty cannot publish results unless explicitly authorized.
- Admin mutations are checked server-side.
- Invalid and excessive form submissions are handled safely.
