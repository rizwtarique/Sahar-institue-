import type {
  Course,
  Enquiry,
  FacultyMember,
  Notice,
  PublicResult,
} from './types';

export interface CampusPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
}

export const CAMPUS_PHOTOS: CampusPhoto[] = [
  {
    id: 'campus-1',
    title: 'Sahar Institute Campus — View 1',
    caption: 'Batla House, Okhla offline classroom campus for IIT-JEE and NEET-UG preparation.',
    imageUrl: 'https://i.ibb.co/FqkD6WGy/IMG20261227134307.jpg',
  },
  {
    id: 'campus-2',
    title: 'Sahar Institute Campus — View 2',
    caption: 'Real classroom environment supporting focused daily lectures and practice.',
    imageUrl: 'https://i.ibb.co/jZfMLt23/IMG20261227134254.jpg',
  },
  {
    id: 'campus-3',
    title: 'Sahar Institute Campus — View 3',
    caption: 'Inside the Batla House learning spaces used by Classes 11, 12, and Dropper batches.',
    imageUrl: 'https://i.ibb.co/ZRbCFDnn/IMG20261227134234.jpg',
  },
  {
    id: 'campus-4',
    title: 'Sahar Institute Campus — View 4',
    caption: 'Offline study and mentoring facilities at Sahar Institute, New Delhi.',
    imageUrl: 'https://i.ibb.co/KxsbpnQV/IMG20261227134237.jpg',
  },
  {
    id: 'campus-5',
    title: 'Sahar Institute Campus — View 5',
    caption: 'Distraction-free academic setting designed for regular testing and doubt resolution.',
    imageUrl: 'https://i.ibb.co/WNmJzh4Z/IMG20261227134240.jpg',
  },
  {
    id: 'campus-6',
    title: 'Sahar Institute Campus — View 6',
    caption: 'Campus facilities at Batla House, Okhla for JEE and NEET classroom batches.',
    imageUrl: 'https://i.ibb.co/bjpPLLYy/IMG20261227134252.jpg',
  },
];

export const HERO_MEDIA = {
  studentPortrait: '/src/assets/images/hero_student_study_1798127242840.jpg',
  classroomWide: CAMPUS_PHOTOS[0].imageUrl,
};

export const INITIAL_COURSES: Course[] = [
  {
    id: 'crs-jee-two-year',
    slug: 'jee',
    name: 'IIT-JEE Two-Year Classroom Program',
    program: 'JEE',
    targetClass: 'Class 11',
    duration: '2 Academic Years',
    subjects: ['Physics', 'Chemistry', 'Mathematics'],
    weeklyHours: '18–20 hrs / week',
    mode: 'Offline Classroom · Batla House',
    description:
      'Comprehensive preparation covering NCERT board alignment alongside JEE Main and Advanced problem-solving, daily practice sheets, and structured revision cycles.',
    highlights: [
      'Small classroom batches for direct teacher attention',
      'Daily Practice Problems (DPPs) with next-day discussion',
      'Bi-weekly part tests & quarterly full-syllabus mock exams',
      'Dedicated doubt-resolution desk after lecture hours',
    ],
    batches: [],
    isPublished: true,
    isSample: false,
  },
  {
    id: 'crs-neet-two-year',
    slug: 'neet',
    name: 'NEET-UG Two-Year Classroom Program',
    program: 'NEET',
    targetClass: 'Class 11',
    duration: '2 Academic Years',
    subjects: ['Physics', 'Chemistry', 'Botany', 'Zoology'],
    weeklyHours: '18–20 hrs / week',
    mode: 'Offline Classroom · Batla House',
    description:
      'NCERT-first medical entrance program emphasizing conceptual clarity in Physics and Chemistry, high-retention Biology mastery, and timed OMR mock practice.',
    highlights: [
      'Line-by-line NCERT Biology & Organic Chemistry coverage',
      'Offline OMR-based mock testing aligned with NEET exam pattern',
      'Weekly error-analysis sheets for speed and negative-mark control',
      'Regular parent-mentor progress updates',
    ],
    batches: [],
    isPublished: true,
    isSample: false,
  },
  {
    id: 'crs-jee-dropper',
    slug: 'jee',
    name: 'JEE Intensive One-Year / Dropper Batch',
    program: 'JEE',
    targetClass: 'Class 12 / Dropper',
    duration: '1 Academic Year',
    subjects: ['Physics', 'Chemistry', 'Mathematics'],
    weeklyHours: '24 hrs / week',
    mode: 'Offline Classroom · Batla House',
    description:
      'Focused single-year sprint for Class 12 students and repeaters targeting significant score jumps through rapid syllabus revision and high-frequency mock tests.',
    highlights: [
      'Diagnostic entry assessment to pinpoint weak chapters early',
      'Previous-year question (PYQ) deep-dive workshops',
      'Simulated CBT-style score analysis and time allocation drills',
      'One-to-one faculty mentoring for exam temperament',
    ],
    batches: [],
    isPublished: true,
    isSample: false,
  },
  {
    id: 'crs-neet-dropper',
    slug: 'neet',
    name: 'NEET Intensive One-Year / Dropper Batch',
    program: 'NEET',
    targetClass: 'Class 12 / Dropper',
    duration: '1 Academic Year',
    subjects: ['Physics', 'Chemistry', 'Biology'],
    weeklyHours: '24 hrs / week',
    mode: 'Offline Classroom · Batla House',
    description:
      'High-discipline offline program engineered for Class 12 and dropper aspirants seeking complete NCERT revision, daily test drills, and stronger Physics accuracy.',
    highlights: [
      'Physics-strengthening clinics designed for medical aspirants',
      'Daily Biology rapid-recall sheets and assertion-reason practice',
      'Full-length 720-mark OMR test series with review lectures',
      'Structured study planner with weekly accountability checks',
    ],
    batches: [],
    isPublished: true,
    isSample: false,
  },
];

// Official SAHAR INSTITUTE faculty roster (Classes 11, 12 & Droppers — JEE & NEET)
export const INITIAL_FACULTY: FacultyMember[] = [
  {
    id: 'fac-anees-ahmad',
    displayName: 'Anees Ahmad',
    subject: 'Physics',
    designation: 'Founder of Sahar Institute · Senior Physics Faculty',
    qualification: 'IIT Roorkee',
    experienceText: 'Magician of Physics',
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: 'AA',
    bio: 'Known as the Magician of Physics, Anees Ahmad (IIT Roorkee) leads the Physics department at SAHAR INSTITUTE for Classes 11, 12, and Dropper batches preparing for IIT-JEE and NEET-UG.',
    achievements: '',
    focusAreas: ['Mechanics', 'Electromagnetism', 'Optics', 'Modern Physics'],
    displayOrder: 1,
    isArchived: false,
    isPublished: true,
    isSample: false,
  },
  {
    id: 'fac-sanjay-sir',
    displayName: 'Sanjay Sir',
    subject: 'Chemistry',
    designation: 'Senior Chemistry Faculty',
    qualification: 'IIT Kharagpur',
    experienceText: 'Chemistry Faculty',
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: 'SS',
    bio: 'Sanjay Sir (IIT Kharagpur) leads Chemistry classroom coaching for IIT-JEE and NEET-UG aspirants across Classes 11, 12, and Dropper batches.',
    achievements: '',
    focusAreas: ['Physical Chemistry', 'Organic Chemistry', 'Inorganic Chemistry'],
    displayOrder: 2,
    isArchived: false,
    isPublished: true,
    isSample: false,
  },
  {
    id: 'fac-ayubi-sir',
    displayName: 'Ayubi Sir',
    subject: 'Biology',
    designation: 'Biology Faculty',
    qualification: 'Biology Department',
    experienceText: 'NEET-UG Biology Faculty',
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: 'AS',
    bio: 'Ayubi Sir guides NEET-UG medical aspirants in Botany and Zoology through NCERT-aligned classroom instruction and disciplined revision cycles for Classes 11, 12, and Droppers.',
    achievements: '',
    focusAreas: ['Botany', 'Zoology', 'NCERT Mastery'],
    displayOrder: 3,
    isArchived: false,
    isPublished: true,
    isSample: false,
  },
  {
    id: 'fac-asim-sir',
    displayName: 'Asim Sir',
    subject: 'Mathematics',
    designation: 'Mathematics Faculty',
    qualification: 'Mathematics Department',
    experienceText: 'IIT-JEE Mathematics Faculty',
    photoUrl: null,
    photoDetailUrl: null,
    photoThumbUrl: null,
    photoBlurUrl: null,
    initials: 'AS',
    bio: 'Asim Sir mentors IIT-JEE aspirants across Classes 11, 12, and Dropper batches with structured problem-solving in Algebra, Calculus, Coordinate Geometry, and Vectors.',
    achievements: '',
    focusAreas: ['Calculus', 'Algebra', 'Coordinate Geometry', 'Vectors'],
    displayOrder: 4,
    isArchived: false,
    isPublished: true,
    isSample: false,
  },
];

// Intentionally empty by default: only evidence-verified, permission-confirmed results appear publicly.
export const INITIAL_RESULTS: PublicResult[] = [];

export const INITIAL_NOTICES: Notice[] = [
  {
    id: 'not-admissions-open',
    title: 'Admissions & Counselling Open — Academic Session 2026–27',
    body: 'Offline campus counselling is open for JEE and NEET batches (Classes 11, 12 & Droppers) in Batla House, Okhla. Book an enquiry slot online to confirm timings and batch availability.',
    audience: 'all',
    publishedAt: '2026-12-10T09:00:00.000Z',
    isPublished: true,
  },
];

// Intentionally empty by default: no fabricated student enquiries are seeded into production views.
export const INITIAL_ENQUIRIES: Enquiry[] = [];

export const ACADEMIC_DEPARTMENTS = [
  {
    subject: 'Physics',
    tracks: 'JEE Main & Advanced · NEET-UG',
    focus: 'Mechanics, Electromagnetism, Optics, Modern Physics & Numerical Accuracy',
  },
  {
    subject: 'Chemistry',
    tracks: 'JEE Main & Advanced · NEET-UG',
    focus: 'Physical Chemistry Numerics, Organic Reaction Mechanisms & NCERT Inorganic',
  },
  {
    subject: 'Mathematics',
    tracks: 'IIT-JEE · Classes 11, 12 & Dropper',
    focus: 'Calculus, Coordinate Geometry, Algebra, Vectors & Multi-Step Problem Solving',
  },
  {
    subject: 'Biology',
    tracks: 'NEET-UG · Classes 11, 12 & Dropper',
    focus: 'Botany, Zoology, NCERT Line-by-Line Revision & Assertion-Reason Drills',
  },
];

export type FaqCategory = 'timings' | 'fees' | 'scholarship' | 'hostel';

export interface InstituteFaqItem {
  id: string;
  category: FaqCategory;
  categoryLabel: string;
  audienceNote: string;
  question: string;
  answer: string;
  highlight: string;
}

export const FAQ_CATEGORIES: ReadonlyArray<{
  value: 'all' | FaqCategory;
  label: string;
  shortLabel: string;
  summary: string;
}> = [
  {
    value: 'all',
    label: 'All Topics',
    shortLabel: 'All',
    summary: 'Complete parent & student guide',
  },
  {
    value: 'timings',
    label: 'Batch Timings',
    shortLabel: 'Timings',
    summary: 'Morning dropper & evening school-sync slots',
  },
  {
    value: 'fees',
    label: 'Fee Structure',
    shortLabel: 'Fees',
    summary: 'Transparent tuition, books & installments',
  },
  {
    value: 'scholarship',
    label: 'Scholarship Tests',
    shortLabel: 'Scholarships',
    summary: 'Offline diagnostic merit waivers & rules',
  },
  {
    value: 'hostel',
    label: 'Hostel & Stay',
    shortLabel: 'Hostel',
    summary: 'Verified boys’ & girls’ PGs in Batla House',
  },
];

export const INSTITUTE_FAQS: InstituteFaqItem[] = [
  // Batch Timings (01–03)
  {
    id: 'faq-timings-slots',
    category: 'timings',
    categoryLabel: 'Batch Timings',
    audienceNote: 'Classes 11, 12 & Droppers',
    question: 'What are the daily classroom batch timings for Classes 11, 12, and Droppers?',
    answer:
      'Morning batches typically run between 8:00 AM and 1:30 PM (5 to 6 days a week) for Class 12 pass and Dropper students who want full afternoon hours reserved for self-study. Afternoon and evening batches run from 3:30 PM to 7:30 PM on weekdays—paired with structured weekend practice blocks—so Class 11 and 12 school-going students never face school timing clashes.',
    highlight: 'Separate morning (Dropper) and afternoon/evening (Class 11–12) offline batches.',
  },
  {
    id: 'faq-timings-dpp',
    category: 'timings',
    categoryLabel: 'Batch Timings',
    audienceNote: 'Weekly Schedule & Doubt Desk',
    question: 'How many weekly lecture hours and doubt-clearing slots are included?',
    answer:
      'Class 11 and Class 12 tracks receive 18–20 offline instructional hours per week across Physics, Chemistry, and Mathematics or Biology, while Dropper sprint batches run 24 hours per week. Every lecture day includes a dedicated 45–60 minute post-class faculty doubt counter so Daily Practice Problem (DPP) questions are resolved the very same day.',
    highlight: '18–24 lecture hours/week plus daily same-day doubt desk access.',
  },
  {
    id: 'faq-timings-tests',
    category: 'timings',
    categoryLabel: 'Batch Timings',
    audienceNote: 'Testing & Backup Support',
    question: 'When are mock tests held, and how do students catch up after a missed lecture?',
    answer:
      'Bi-weekly part tests and quarterly full-syllabus OMR/CBT simulations are scheduled on alternate Sundays at our Batla House centre to build authentic 3-hour exam stamina. If a student misses a lecture for school practicals or illness, faculty provide printed revision handouts, backup doubt-desk walkthroughs, and digital notes on the Student Portal.',
    highlight: 'Alternate-Sunday OMR/CBT tests with structured backup doubt review.',
  },

  // Fee Structure (04–06)
  {
    id: 'faq-fees-included',
    category: 'fees',
    categoryLabel: 'Fee Structure',
    audienceNote: 'Academic Inclusions',
    question: 'What does the SAHAR INSTITUTE academic fee structure cover?',
    answer:
      'Your program fee covers full-year offline classroom instruction across all JEE or NEET subjects, printed topic modules, Daily Practice Problem (DPP) sheets, scheduled bi-weekly and full-syllabus test series, and full Student Portal access for attendance logs, exam analytics, and QR-verified PDF report cards with zero hidden charges.',
    highlight: 'Includes classroom lectures, printed study modules, test series, and Student Portal.',
  },
  {
    id: 'faq-fees-installments',
    category: 'fees',
    categoryLabel: 'Fee Structure',
    audienceNote: 'Installments & Receipts',
    question: 'Can parents pay the annual coaching fee in installments?',
    answer:
      'Yes. Families may choose either a one-time lump-sum payment (which qualifies for a direct fee concession) or split the tuition across structured term installments. Every installment due date, concession entry, payment mode, and official fee receipt is recorded transparently in the Student Portal Fee Ledger.',
    highlight: 'Both lump-sum concessions and structured multi-installment plans are supported.',
  },
  {
    id: 'faq-fees-sheet',
    category: 'fees',
    categoryLabel: 'Fee Structure',
    audienceNote: 'Track-Wise Breakdown',
    question: 'How do I receive the exact fee schedule for my child’s batch?',
    answer:
      'Because fees vary slightly across One-Year Dropper sprints, Two-Year Class 11–12 integrated batches, and applicable merit or sibling scholarships, our Batla House admissions desk shares the signed fee breakdown directly during campus counselling or over WhatsApp/phone enquiry callbacks.',
    highlight: 'Written track-wise fee breakup shared upfront during Batla House counselling.',
  },

  // Scholarship Tests (07–09)
  {
    id: 'faq-scholarship-test',
    category: 'scholarship',
    categoryLabel: 'Scholarship Tests',
    audienceNote: 'Merit Entry Rounds',
    question: 'Does SAHAR INSTITUTE conduct a scholarship-cum-admission test?',
    answer:
      'Yes. Ahead of each major Class 11, Class 12, and Dropper intake cycle, SAHAR INSTITUTE conducts an offline Sahar Merit & Diagnostic Assessment at the Batla House campus. High-performing students earn direct tuition fee waivers alongside a topic-wise diagnostic review before classes begin.',
    highlight: 'Offline merit assessment grants direct tuition fee concessions before batch start.',
  },
  {
    id: 'faq-scholarship-syllabus',
    category: 'scholarship',
    categoryLabel: 'Scholarship Tests',
    audienceNote: 'Pattern & Preparation',
    question: 'What is the syllabus and question pattern of the scholarship test?',
    answer:
      'The paper focuses purely on conceptual clarity rather than trick questions: Class 11 entrants are tested on Class 9–10 NCERT Science and Mathematics fundamentals, while Class 12 and Dropper entrants are evaluated on core Class 11 NCERT Physics, Chemistry, and Mathematics or Biology in an objective MCQ format.',
    highlight: 'NCERT-aligned objective MCQs based on your last completed board class.',
  },
  {
    id: 'faq-scholarship-concessions',
    category: 'scholarship',
    categoryLabel: 'Scholarship Tests',
    audienceNote: 'Board Merit & Siblings',
    question: 'Are fee waivers also offered for strong board scores or sibling admissions?',
    answer:
      'Yes. Students presenting verified Class 10 or Class 12 board marksheets with strong science/mathematics percentages, as well as families enrolling two siblings simultaneously, are eligible for special merit and family fee concessions reviewed transparently by the Admin desk.',
    highlight: 'Additional merit waivers for board performers and sibling enrollments.',
  },

  // Hostel Facilities in Batla House (10–12)
  {
    id: 'faq-hostel-availability',
    category: 'hostel',
    categoryLabel: 'Hostel & Stay',
    audienceNote: 'Outstation Students',
    question: 'Are safe hostel and PG facilities available near the Batla House campus?',
    answer:
      'Yes. For students relocating from outside Delhi NCR, separate boys’ and girls’ PG accommodations and student hostels are available within a 5 to 10 minute walk of SAHAR INSTITUTE in Batla House, Okhla. Keeping commute under 10 minutes preserves crucial daily study and rest hours.',
    highlight: 'Separate boys’ and girls’ hostels within a 5–10 minute walk of classrooms.',
  },
  {
    id: 'faq-hostel-amenities',
    category: 'hostel',
    categoryLabel: 'Hostel & Stay',
    audienceNote: 'Room, Meals & Study Setup',
    question: 'What amenities are provided in student hostels and PGs around Batla House?',
    answer:
      'Nearby partner hostels and student PGs typically provide single, twin, or triple-sharing furnished rooms with study desks, three freshly cooked daily meals, RO drinking water, high-speed study Wi-Fi, inverter/power backup, and gated warden supervision with evening entry timings.',
    highlight: 'Furnished study rooms, hygienic daily meals, Wi-Fi, power backup, and supervision.',
  },
  {
    id: 'faq-hostel-support',
    category: 'hostel',
    categoryLabel: 'Hostel & Stay',
    audienceNote: 'Campus & Metro Access',
    question: 'How does the institute assist parents in inspecting and finalizing accommodation?',
    answer:
      'Our Batla House student support desk connects visiting parents directly with trusted local hostel wardens, reading libraries, and student-friendly mess options near Okhla Vihar and Jamia Millia Islamia Metro (Magenta Line) so families can inspect rooms personally before confirming admission.',
    highlight: 'Direct walk-in inspection guidance near Okhla Vihar & Jamia Metro stations.',
  },
];

export function filterInstituteFaqs(
  faqs: readonly InstituteFaqItem[],
  category: 'all' | FaqCategory,
): InstituteFaqItem[] {
  if (category === 'all') {
    return [...faqs];
  }
  return faqs.filter((item) => item.category === category);
}

export function getAdmissionsPreviewFaqs(
  faqs: readonly InstituteFaqItem[],
): InstituteFaqItem[] {
  const categories: FaqCategory[] = ['timings', 'fees', 'scholarship', 'hostel'];
  return categories
    .map((cat) => faqs.find((item) => item.category === cat))
    .filter((item): item is InstituteFaqItem => Boolean(item));
}

