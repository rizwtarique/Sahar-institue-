import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Database,
  FileText,
  Mail,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { DawnBackground } from '../components/ui/DawnUI';
import { MarkerHighlight, SectionHeading } from '../components/ui/Primitives';
import { INSTITUTE_CONFIG } from '../lib/config';

interface LegalPageProps {
  onNavigate: (path: string) => void;
}

function ConfirmBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-[#F8ECF4] text-[#8E1F74] border border-[#C76AA3]/40 dark:bg-[#332726] dark:text-[#E69EC9]">
      [TO CONFIRM]
    </span>
  );
}

/* ---------------- PRIVACY POLICY PAGE ---------------- */
export function PrivacyPolicyPage({ onNavigate }: LegalPageProps) {
  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Legal & Data Protection"
            title={
              <>
                <MarkerHighlight>Privacy Policy</MarkerHighlight>
              </>
            }
            description="How SAHAR INSTITUTE collects, uses, stores, and protects student, parent, and visitor information across our admissions website and academic portals."
          />
          <p className="text-xs font-mono text-[var(--text-muted)]">
            Last updated: <ConfirmBadge /> · Applicable to saharinstitute.in and Batla House campus admissions
          </p>
        </div>
      </DawnBackground>

      <section className="py-12 lg:py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
              <Database className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                1. Information We Collect
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm text-[var(--text-muted)] leading-relaxed">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-[var(--text)]">
                  Admission Enquiry &amp; Counselling Forms
                </h3>
                <ul className="list-disc pl-4 space-y-1.5">
                  <li>Student full name and optional parent/guardian name.</li>
                  <li>10-digit Indian mobile number and preferred callback window.</li>
                  <li>Target examination (IIT-JEE or NEET-UG), current class, and optional notes.</li>
                  <li>Explicit callback consent confirmation and source page path.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-[var(--text)]">
                  Student, Faculty &amp; Admin Portals
                </h3>
                <ul className="list-disc pl-4 space-y-1.5">
                  <li>Account identity details (name, email, role, registration or faculty code).</li>
                  <li>Academic records: batch assignment, attendance logs, assignments, and CBT/offline marks.</li>
                  <li>QR-verified report card records, fee ledger entries, and uploaded study materials.</li>
                  <li>Basic security &amp; abuse-prevention logs (IP rate limits and audit timestamps).</li>
                </ul>
              </div>
            </div>
          </article>

          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
              <FileText className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                2. Why We Collect This Information
              </h2>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-sm text-[var(--text-muted)] leading-relaxed">
              <li>
                <strong className="text-[var(--text)]">Admissions &amp; Counselling:</strong> To contact prospective
                students and parents regarding JEE/NEET batch timings, campus visits, and counselling callbacks.
              </li>
              <li>
                <strong className="text-[var(--text)]">Classroom &amp; Academic Operations:</strong> To manage
                enrolled student batches, track daily classroom attendance, share batch notes, conduct online CBT /
                offline tests, and publish verified report cards.
              </li>
              <li>
                <strong className="text-[var(--text)]">Fee &amp; Receipt Administration:</strong> To maintain
                accurate student fee ledgers and payment records issued by the institute office.
              </li>
              <li>
                <strong className="text-[var(--text)]">Security &amp; Verification:</strong> To prevent automated
                spam submissions, protect portal accounts, and allow cryptographic QR report-card verification.
              </li>
            </ul>
          </article>

          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
              <Building2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                3. Third-Party Services &amp; Data Sharing
              </h2>
            </div>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              SAHAR INSTITUTE does <strong className="text-[var(--text)]">not</strong> sell, rent, or trade
              student or parent contact data to external marketing agencies. Data is processed only by essential
              infrastructure and communication services required to run the website and portals:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
                <h3 className="font-display font-bold text-[var(--text)]">Supabase</h3>
                <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
                  Used as our managed database, authentication provider, and media/document storage backend for
                  enquiries, faculty/student records, and portal operations.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
                <h3 className="font-display font-bold text-[var(--text)]">Vercel</h3>
                <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
                  Used to host the SAHAR INSTITUTE web application and execute server API routes securely over HTTPS,
                  processing standard request metadata (such as IP address and browser headers).
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
                <h3 className="font-display font-bold text-[var(--text)]">WhatsApp (Meta)</h3>
                <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
                  When you click a WhatsApp chat or &ldquo;Send on WhatsApp&rdquo; button after submitting an enquiry,
                  your enquiry summary opens in WhatsApp to message{' '}
                  <span className="font-mono">{INSTITUTE_CONFIG.phone}</span> under WhatsApp&rsquo;s privacy terms.
                </p>
              </div>
            </div>
          </article>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
                <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[var(--text)]">4. Data Retention</h2>
              </div>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Enquiry records are kept to respond to admissions queries and track follow-ups. Academic, attendance,
                assessment, and fee records for enrolled students are retained during active enrollment and as needed
                for institutional verification.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Exact post-completion retention / purge duration for enquiry logs and alumni records:{' '}
                <ConfirmBadge />.
              </p>
            </article>

            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
                <Users className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[var(--text)]">
                  5. Parental Consent for Minors
                </h2>
              </div>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Most Class 11 and Class 12 JEE/NEET applicants are under 18 years of age. Minor students must submit
                admission enquiries and complete offline enrollment with the knowledge and consent of a parent or
                legal guardian, whose details may be collected for academic and attendance communication.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Formal guardian consent &amp; verification document requirements at admission: <ConfirmBadge />.
              </p>
            </article>
          </div>

          <article className="rounded-2xl border border-[#B74F8E]/35 bg-[#FCF5F9] dark:bg-[var(--surface-raised)] p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
              <Trash2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                6. Access, Correction &amp; Deletion Requests
              </h2>
            </div>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Students, parents, and guardians may request access to, correction of, or deletion of personal enquiry
              or contact information (subject to any mandatory academic or accounting record requirements) by contacting
              the institute directly:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <p className="font-semibold text-[var(--text)]">Email Request</p>
                <a
                  href={`mailto:${INSTITUTE_CONFIG.email}?subject=Data%20Deletion%20or%20Privacy%20Request`}
                  className="mt-1 inline-flex items-center gap-1.5 text-[#8E1F74] dark:text-[#E69EC9] hover:underline break-all"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{INSTITUTE_CONFIG.email}</span>
                </a>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <p className="font-semibold text-[var(--text)]">Office &amp; Helpline</p>
                <p className="mt-1 font-mono text-[var(--text-muted)]">
                  {INSTITUTE_CONFIG.officePhone} · {INSTITUTE_CONFIG.phone}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <p className="font-semibold text-[var(--text)]">Grievance Officer &amp; SLA</p>
                <p className="mt-1 text-[var(--text-muted)]">
                  Designated contact &amp; response timeline: <ConfirmBadge />
                </p>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8E1F74] hover:bg-[#B74F8E] text-white text-sm font-semibold cursor-pointer"
              >
                <span>Contact Admissions Desk</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/terms-and-conditions')}
                className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)] hover:border-[#8E1F74] cursor-pointer"
              >
                <span>Read Terms &amp; Conditions</span>
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}

/* ---------------- TERMS & CONDITIONS PAGE ---------------- */
export function TermsConditionsPage({ onNavigate }: LegalPageProps) {
  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Institutional Rules & Policies"
            title={
              <>
                <MarkerHighlight>Terms &amp; Conditions</MarkerHighlight>
              </>
            }
            description="General terms governing admission enquiries, classroom enrollment, fee administration, attendance, discipline, study material usage, and academic expectations at SAHAR INSTITUTE."
          />
          <p className="text-xs font-mono text-[var(--text-muted)]">
            Last updated: <ConfirmBadge /> · Applicable to offline classroom batches in {INSTITUTE_CONFIG.locationShort}
          </p>
        </div>
      </DawnBackground>

      <section className="py-12 lg:py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {/* Prominent No-Guarantee Notice */}
          <article className="rounded-2xl border-2 border-[#8E1F74]/40 bg-[#FCF5F9] dark:bg-[#29211f] p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2.5 text-[#8E1F74] dark:text-[#E69EC9]">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                No Guarantee of Ranks, Scores, or College Admission
              </h2>
            </div>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              SAHAR INSTITUTE provides structured offline classroom teaching, practice materials, and periodic testing
              for IIT-JEE and NEET-UG preparation. However, <strong className="text-[var(--text)]">SAHAR INSTITUTE makes
              no guarantee, promise, or warranty of any specific examination rank, percentile, score, cut-off, or
              selection into any medical or engineering institution.</strong>
            </p>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Competitive exam performance depends primarily on each student&rsquo;s individual effort, consistency,
              attendance, and exam-day execution. Any verified past student outcomes displayed on the website reflect
              historical individual achievements and do not guarantee future results for any student.
            </p>
          </article>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-[var(--text)]">1. Admissions &amp; Batch Allocation</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Submitting an online admission enquiry or booking a counselling callback does not automatically confirm
                admission. Enrollment in IIT-JEE or NEET-UG classroom batches is subject to seat availability, program
                suitability, and in-person verification at the Batla House office.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Specific batch eligibility criteria, diagnostic test rules, and required admission documents:{' '}
                <ConfirmBadge />.
              </p>
            </article>

            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-[var(--text)]">2. Fees, Installments &amp; Refunds</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Applicable tuition fees, installment dates, and payment receipts vary by course track and batch
                session and are issued directly by the institute office and recorded inside the Student Portal Fee
                Ledger.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Official batch fee schedule, non-refundable registration/material components, late-fee terms, and
                withdrawal / refund eligibility window: <ConfirmBadge />.
              </p>
            </article>

            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-[var(--text)]">3. Attendance &amp; Assessments</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Enrolled students are expected to attend scheduled offline lectures on time and appear for scheduled OMR
                and online CBT mock tests. Daily classroom attendance is recorded by faculty and visible to students and
                institute administrators.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Minimum attendance percentage threshold and prior leave-intimation policy for parents/guardians:{' '}
                <ConfirmBadge />.
              </p>
            </article>

            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-[var(--text)]">4. Student Conduct &amp; Discipline</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Students must maintain respectful conduct toward faculty, staff, and peers, preserve a distraction-free
                classroom environment, and avoid any form of unfair means or malpractice during tests or CBT
                assessments.
              </p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Formal disciplinary warning, parent notification, and expulsion / fee-forfeiture rules:{' '}
                <ConfirmBadge />.
              </p>
            </article>
          </div>

          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-3">
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              5. Study Material, Digital Resources &amp; Portal Access
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Printed sheets, DPPs, test papers, classroom notes, Google Drive links, and Student Portal login
              credentials are provided strictly for the personal academic preparation of the enrolled student. Sharing
              portal credentials, re-uploading institute material publicly, or reproducing content for commercial use is
              prohibited.
            </p>
          </article>

          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text)]">
                Questions about admissions or institutional policies?
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Clarify fee, batch, and policy details directly with our Batla House office before enrollment.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8E1F74] hover:bg-[#B74F8E] text-white text-sm font-semibold cursor-pointer"
              >
                <span>Visit Contact Page</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/privacy-policy')}
                className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)] hover:border-[#8E1F74] cursor-pointer"
              >
                <span>Privacy Policy</span>
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
