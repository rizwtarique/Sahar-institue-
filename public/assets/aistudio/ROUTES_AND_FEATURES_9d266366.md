# Routes and Feature Requirements

## Public website

| Route | Main content | Primary action |
|---|---|---|
| `/` | Hero, programs, teaching approach, faculty preview, verified results, testimonials, FAQ, location | Enquire now |
| `/about` | Institute introduction, mission, teaching philosophy | Contact admissions |
| `/courses` | JEE and NEET program overview | Ask about a course |
| `/courses/jee` | Verified JEE course details, eligibility, batch information | Enquire for JEE |
| `/courses/neet` | Verified NEET course details, eligibility, batch information | Enquire for NEET |
| `/faculty` | Approved teacher profiles | Enquire |
| `/results` | Approved student achievements and result details | Join a program |
| `/admissions` | Admission steps, enquiry form, FAQs | Submit enquiry |
| `/gallery` | Approved classroom and institute photos | Visit / enquire |
| `/contact` | Verified address, phone, WhatsApp, map | Call / message |

## Student portal

| Route | Requirements |
|---|---|
| `/student/login` | Secure sign-in |
| `/student/dashboard` | Summary of student-specific information |
| `/student/attendance` | Own attendance records |
| `/student/results` | Own test results |
| `/student/assignments` | Assignments and due dates |
| `/student/profile` | Own profile and allowed edits |

## Admin portal

| Route | Requirements |
|---|---|
| `/admin/login` | Secure admin sign-in |
| `/admin/dashboard` | Enquiry and student overview |
| `/admin/enquiries` | Search, filter, view, update status, internal notes |
| `/admin/students` | Authorized student record management |
| `/admin/courses` | Course and batch management |
| `/admin/faculty` | Faculty profile management |
| `/admin/results` | Draft, review, publish, unpublish results |
| `/admin/notices` | Create and manage notices |

## Functional requirements

### Admission enquiries
- Required-field validation.
- Server-side validation.
- Spam and rate-limit protection.
- Consent to contact.
- Save enquiry timestamp and source page.
- Admin status tracking.
- Clear success and error states.

### Content management
- Admin can update approved public content.
- Draft and published states for results and notices.
- Only authorized users can publish student achievements.
- Store image alt text and captions.

### Student data
- Students see only their own records.
- Admin access is role-restricted.
- Sensitive documents use private storage.
- Record important administrative changes where appropriate.

## Non-functional requirements

- Responsive on mobile, tablet, and desktop.
- Good Core Web Vitals and optimized images.
- Search-engine-friendly metadata.
- Accessible keyboard navigation.
- Secure session handling.
- Graceful loading, empty, and error states.
- No fabricated institute claims or placeholder data in production.
