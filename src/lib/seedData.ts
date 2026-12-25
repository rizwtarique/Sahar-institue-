import type {
  Course,
  Enquiry,
  FacultyMember,
  Notice,
  PublicResult,
} from './types';

export const HERO_MEDIA = {
  studentPortrait: '/src/assets/images/hero_student_study_1798127242840.jpg',
  classroomWide: '/src/assets/images/campus_classroom_1798127243380.jpg',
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
    designation: 'Senior Physics Faculty',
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

export const INSTITUTE_FAQS = [
  {
    question: 'Which competitive exams and classes does Sahar Institute teach?',
    answer:
      'We focus exclusively on offline classroom coaching for IIT-JEE (Main & Advanced) and NEET-UG (Medical) for Classes 11, 12, and Dropper/Repeater students at our Batla House, Okhla campus in Delhi.',
  },
  {
    question: 'How do I check current batch timings and fee structure?',
    answer:
      'Submit the short Admission Enquiry form with your target exam and class level. Our admissions team will reach out during your preferred callback window with the latest schedule and fee details.',
  },
  {
    question: 'Are classes conducted offline in classrooms?',
    answer:
      'Yes. Sahar Institute is centered on structured offline classroom learning—direct board teaching, daily practice discussions, in-person doubt counters, and scheduled offline mock tests.',
  },
  {
    question: 'How do parents stay updated on attendance and test scores?',
    answer:
      'Faculty and the admissions desk share regular attendance and test performance updates directly with parents via scheduled review calls, WhatsApp alerts, and in-person campus meetings.',
  },
  {
    question: 'Can Class 12 or dropper students join a focused one-year batch?',
    answer:
      'Yes. Dedicated one-year JEE and NEET intensive tracks are planned for Class 12 and repeater students. Use the enquiry form to ask about upcoming diagnostic slots and batch start dates.',
  },
  {
    question: 'What is required to publish a student result or testimonial on the site?',
    answer:
      'We follow a strict verification policy: results and testimonials are published only after supporting evidence and student/guardian permission are confirmed in the Admin Console.',
  },
];
