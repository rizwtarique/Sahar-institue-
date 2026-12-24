# Proposed Supabase Database Schema

This is an initial schema proposal. Confirm the institute's actual academic workflow before applying production migrations.

## 1. Entity relationships

```mermaid
erDiagram
    PROFILES ||--o| STUDENTS : has
    COURSES ||--o{ BATCHES : contains
    BATCHES ||--o{ STUDENTS : enrolls
    STUDENTS ||--o{ ATTENDANCE : records
    STUDENTS ||--o{ TEST_RESULTS : receives
    STUDENTS ||--o{ ASSIGNMENT_SUBMISSIONS : submits
    ASSIGNMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : has
    COURSES ||--o{ ASSIGNMENTS : includes
    PROFILES ||--o{ ENQUIRIES : manages
```

## 2. Tables

### `profiles`
- `id uuid primary key references auth.users(id)`
- `full_name text not null`
- `phone text`
- `role text not null` — constrained to `admin`, `faculty`, `student`
- `created_at timestamptz`
- `updated_at timestamptz`

Do not allow users to set their own privileged role. Role assignment must happen through a trusted administrative process.

### `enquiries`
- `id uuid primary key`
- `student_name text not null`
- `parent_name text null`
- `phone text not null`
- `program text not null` — `JEE` or `NEET`
- `current_class text null`
- `preferred_callback_time text null`
- `consent_to_contact boolean not null`
- `status text not null default 'new'`
- `source_page text null`
- `admin_notes text null`
- `assigned_to uuid null references profiles(id)`
- `created_at timestamptz`
- `updated_at timestamptz`

Public users should be able to submit enquiries through a controlled server endpoint. Do not expose all enquiries to anonymous users.

### `courses`
- `id uuid primary key`
- `name text not null`
- `program text not null`
- `description text`
- `is_published boolean default false`
- `created_at timestamptz`
- `updated_at timestamptz`

### `batches`
- `id uuid primary key`
- `course_id uuid references courses(id)`
- `name text not null`
- `schedule text`
- `start_date date`
- `is_active boolean default true`

### `students`
- `id uuid primary key`
- `profile_id uuid unique references profiles(id)`
- `batch_id uuid references batches(id)`
- `admission_number text unique`
- `enrollment_status text`
- `created_at timestamptz`

### `attendance`
- `id uuid primary key`
- `student_id uuid references students(id)`
- `class_date date not null`
- `status text not null`
- `marked_by uuid references profiles(id)`
- `created_at timestamptz`

### `tests`
- `id uuid primary key`
- `title text not null`
- `course_id uuid references courses(id)`
- `test_date date`
- `maximum_marks numeric`
- `is_published boolean default false`

### `test_results`
- `id uuid primary key`
- `test_id uuid references tests(id)`
- `student_id uuid references students(id)`
- `marks_obtained numeric`
- `remarks text`
- `published_at timestamptz`

### `assignments`
- `id uuid primary key`
- `course_id uuid references courses(id)`
- `title text not null`
- `description text`
- `due_at timestamptz`
- `attachment_path text`
- `is_published boolean default false`

### `assignment_submissions`
- `id uuid primary key`
- `assignment_id uuid references assignments(id)`
- `student_id uuid references students(id)`
- `submission_path text`
- `submitted_at timestamptz`
- `status text`

### `faculty`
- `id uuid primary key`
- `profile_id uuid references profiles(id)`
- `display_name text not null`
- `subject text`
- `qualification text`
- `experience_text text`
- `photo_path text`
- `bio text`
- `is_published boolean default false`

### `public_results`
- `id uuid primary key`
- `student_display_name text not null`
- `program text`
- `exam_year integer`
- `achievement text not null`
- `rank_or_score text`
- `photo_path text`
- `permission_confirmed boolean not null default false`
- `is_published boolean default false`
- `created_at timestamptz`

Only publish results with supporting evidence and appropriate student/guardian permission.

### `notices`
- `id uuid primary key`
- `title text not null`
- `body text not null`
- `audience text not null`
- `published_at timestamptz`
- `is_published boolean default false`
- `created_by uuid references profiles(id)`

## 3. Security and indexing notes

- Enable RLS on every table containing private or administrative data.
- Students may select only rows linked to their authenticated profile.
- Faculty access should be limited to the records required for their duties.
- Admin policies should check a trusted role claim or protected profile record.
- Anonymous users must not select student records, enquiries, attendance, or test results.
- Add indexes to foreign keys and common filters such as enquiry status, created date, batch, and student ID.
- Use migrations in version control.
- Add audit logging for sensitive administrative changes if required.

The schema is a starting point, not a substitute for reviewing real institute workflows and applicable privacy requirements.
