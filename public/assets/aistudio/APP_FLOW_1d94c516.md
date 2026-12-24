# Application Flow

## 1. Public visitor journey

```mermaid
flowchart TD
    START[Visitor opens website] --> HOME[Homepage]
    HOME --> CHOICE{What do they need?}
    CHOICE --> COURSE[Explore JEE / NEET]
    CHOICE --> ABOUT[Learn about Sahar]
    CHOICE --> FACULTY[Meet faculty]
    CHOICE --> RESULTS[View verified results]
    CHOICE --> CONTACT[Find institute / contact]
    COURSE --> ENQUIRE[Admission enquiry]
    ABOUT --> ENQUIRE
    FACULTY --> ENQUIRE
    RESULTS --> ENQUIRE
    CONTACT --> ENQUIRE
    ENQUIRE --> VALIDATE[Validate form]
    VALIDATE -->|Valid| SAVE[Save enquiry]
    VALIDATE -->|Invalid| FIX[Show field errors]
    FIX --> ENQUIRE
    SAVE --> CONFIRM[Show confirmation]
    CONFIRM --> WHATSAPP[Optional WhatsApp conversation]
```

## 2. Admission enquiry flow

1. Visitor selects an enquiry CTA.
2. Form asks for only the information the institute needs.
3. Suggested initial fields:
   - Student name
   - Parent/guardian name (optional, subject to institute preference)
   - Mobile number
   - Interested program: JEE or NEET
   - Current class / academic level
   - Preferred callback time (optional)
   - Consent to be contacted
4. Client-side validation provides quick feedback.
5. Server validates again and applies spam protection.
6. Store the enquiry with status `new`.
7. Show a clear success message.
8. Admin can review, assign, update status, and add internal notes.
9. Optional notification can alert the admissions team.

Do not ask for unnecessary sensitive information on the public enquiry form.

## 3. Admin journey

```mermaid
flowchart TD
    LOGIN[Admin login] --> AUTH{Authenticated and admin role?}
    AUTH -->|No| DENY[Access denied / sign in]
    AUTH -->|Yes| DASH[Admin dashboard]
    DASH --> ENQ[Manage enquiries]
    DASH --> STUDENTS[Manage students]
    DASH --> COURSES[Manage courses and batches]
    DASH --> FACULTY[Manage faculty]
    DASH --> RESULTS[Manage published results]
    DASH --> NOTICES[Manage notices]
    ENQ --> UPDATE[Update status / notes]
    STUDENTS --> RECORD[View or update authorized student record]
    RESULTS --> REVIEW[Review and publish verified result]
```

Admin capabilities:
- View enquiry totals and recent enquiries.
- Search and filter enquiries.
- Update enquiry status: new, contacted, counselling, admitted, closed.
- Add internal notes.
- Create and update course and batch information.
- Manage faculty profiles.
- Publish verified results and notices.
- Create student accounts or invite students through a controlled process.

## 4. Student journey

```mermaid
flowchart TD
    SLOGIN[Student login] --> CHECK{Valid student session?}
    CHECK -->|No| ERROR[Show sign-in error]
    CHECK -->|Yes| SDASH[Student dashboard]
    SDASH --> PROFILE[Profile]
    SDASH --> ATT[Attendance]
    SDASH --> TEST[Test results]
    SDASH --> ASSIGN[Assignments]
    SDASH --> NOTICE[Notices]
```

Student capabilities:
- View their own profile.
- View their own attendance.
- View their own test results.
- View assignments and notices.
- Update only approved profile fields.

Students must never be able to access another student's records by changing a URL or request parameter.

## 5. Navigation and conversion rules

- Keep an admission CTA visible in the desktop navigation.
- On mobile, provide a clear and accessible enquiry action.
- Use contextual CTAs on course, faculty, and results pages.
- Add WhatsApp as an optional contact channel, not as a replacement for accessible forms.
- Avoid dead-end pages; provide a next relevant action.
