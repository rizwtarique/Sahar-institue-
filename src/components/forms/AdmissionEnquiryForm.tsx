import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { INSTITUTE_CONFIG } from '../../lib/config';
import { buildWhatsAppUrl, enquirySchema } from '../../lib/validation';
import type { ProgramType } from '../../lib/types';

interface AdmissionEnquiryFormProps {
  defaultProgram?: ProgramType;
  sourcePage?: string;
  compact?: boolean;
  heading?: string;
  subheading?: string;
}

const CLASS_OPTIONS = [
  'Class 11',
  'Class 12',
  'Class 12 / Dropper',
];

const CALLBACK_OPTIONS = [
  'Morning (10 AM – 1 PM)',
  'Afternoon (1 PM – 4 PM)',
  'Evening (4 PM – 7 PM)',
  'Anytime (10 AM – 7 PM)',
];

export function AdmissionEnquiryForm({
  defaultProgram = 'JEE',
  sourcePage = '/',
  compact = false,
  heading = 'Request Admission Counselling',
  subheading = 'Share basic details below. Our Batla House admissions desk will contact you with verified batch timings and fee details.',
}: AdmissionEnquiryFormProps) {
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [program, setProgram] = useState<ProgramType>(defaultProgram);
  const [currentClass, setCurrentClass] = useState('Class 11');
  const [preferredCallbackTime, setPreferredCallbackTime] = useState(CALLBACK_OPTIONS[2]);
  const [consentToContact, setConsentToContact] = useState(false);
  const [website, setWebsite] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittedInfo, setSubmittedInfo] = useState<{
    id: string;
    studentName: string;
    program: ProgramType;
  } | null>(null);

  const inFlightRef = useRef(false);

  useEffect(() => {
    setProgram(defaultProgram);
  }, [defaultProgram]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setFormError('');
    setFieldErrors({});

    const parsed = enquirySchema.safeParse({
      studentName,
      parentName,
      phone,
      program,
      currentClass,
      preferredCallbackTime,
      consentToContact,
      sourcePage,
      website,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      const flat = parsed.error.flatten().fieldErrors;
      for (const [k, msgs] of Object.entries(flat)) {
        if (msgs && msgs[0]) nextErrors[k] = msgs[0];
      }
      setFieldErrors(nextErrors);
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const res = await api.submitEnquiry({
        studentName: parsed.data.studentName,
        parentName: parsed.data.parentName,
        phone: parsed.data.phone,
        program: parsed.data.program,
        currentClass: parsed.data.currentClass,
        preferredCallbackTime: parsed.data.preferredCallbackTime,
        consentToContact: true,
        sourcePage,
        website,
      });
      setFormError('');
      setFieldErrors({});
      setSubmittedInfo({
        id: res.enquiry.id,
        studentName: parsed.data.studentName,
        program: parsed.data.program,
      });
    } catch (err) {
      const apiErr = err as Error & { status?: number; fieldErrors?: Record<string, string[]> };
      setFormError(
        apiErr.status === 404
          ? 'The enquiry service is temporarily unavailable. Please reach us directly on WhatsApp or phone.'
          : apiErr.message || 'Unable to submit enquiry right now.',
      );
      if (apiErr.fieldErrors) {
        const nextErrors: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(apiErr.fieldErrors)) {
          if (msgs && msgs[0]) nextErrors[k] = msgs[0];
        }
        setFieldErrors(nextErrors);
      }
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  if (submittedInfo) {
    const waUrl = INSTITUTE_CONFIG.whatsapp
      ? buildWhatsAppUrl(
          INSTITUTE_CONFIG.whatsapp,
          `Hello Sahar Institute, I submitted an enquiry (${submittedInfo.id}) for ${submittedInfo.studentName} (${submittedInfo.program}). Please share batch details.`,
        )
      : '';

    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-xl border border-[#E8E3EF] bg-white p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-display text-xl font-bold text-[#171321]">Enquiry received</h3>
            <p className="mt-2 text-sm text-[#6B6675] leading-relaxed">
              Thank you, <span className="font-semibold text-[#171321]">{submittedInfo.studentName}</span>. Your{' '}
              {submittedInfo.program} enquiry has been saved with reference{' '}
              <span className="font-mono text-xs text-[#5420B8] tabular-nums">{submittedInfo.id}</span>. Our admissions
              team will call you during your preferred window.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#15803D] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Continue on WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setSubmittedInfo(null);
                  setStudentName('');
                  setParentName('');
                  setPhone('');
                  setConsentToContact(false);
                }}
                className="px-4 py-2 rounded-lg border border-[#E8E3EF] text-sm font-medium text-[#171321] hover:bg-[#F7F3FF] transition-colors cursor-pointer"
              >
                Submit another enquiry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={`rounded-xl border border-[#E8E3EF] bg-white ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'}`}
    >
      <div className="mb-5">
        <h3 className="font-display text-xl font-bold text-[#171321]">{heading}</h3>
        <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">{subheading}</p>
      </div>

      {/* Honeypot field for automated spam filtering */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="enquiry-website">Website</label>
        <input
          id="enquiry-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {formError && (
        <div role="alert" className="mb-4 rounded-lg border border-[#B42318]/30 bg-[#B42318]/5 px-3.5 py-2.5 text-sm text-[#B42318]">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="enq-student-name" className="block text-sm font-medium text-[#171321] mb-1.5">
            Student Name <span className="text-[#B42318]">*</span>
          </label>
          <input
            id="enq-student-name"
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Full name"
            className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm text-[#171321] placeholder:text-[#9690A2] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
          {fieldErrors.studentName && (
            <p className="mt-1 text-xs text-[#B42318]">{fieldErrors.studentName}</p>
          )}
        </div>

        <div>
          <label htmlFor="enq-parent-name" className="block text-sm font-medium text-[#171321] mb-1.5">
            Parent / Guardian Name
          </label>
          <input
            id="enq-parent-name"
            type="text"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Optional"
            className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm text-[#171321] placeholder:text-[#9690A2] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
        </div>

        <div>
          <label htmlFor="enq-phone" className="block text-sm font-medium text-[#171321] mb-1.5">
            Mobile Number <span className="text-[#B42318]">*</span>
          </label>
          <input
            id="enq-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit Indian number"
            className="w-full rounded-lg border border-[#E8E3EF] px-3.5 py-2.5 text-sm text-[#171321] placeholder:text-[#9690A2] tabular-nums focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-[#B42318]">{fieldErrors.phone}</p>
          )}
        </div>

        <div>
          <label htmlFor="enq-program" className="block text-sm font-medium text-[#171321] mb-1.5">
            Interested Program <span className="text-[#B42318]">*</span>
          </label>
          <select
            id="enq-program"
            value={program}
            onChange={(e) => setProgram(e.target.value as ProgramType)}
            className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3.5 py-2.5 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          >
            <option value="JEE">IIT-JEE (Main &amp; Advanced)</option>
            <option value="NEET">NEET-UG (Medical)</option>
          </select>
        </div>

        <div>
          <label htmlFor="enq-class" className="block text-sm font-medium text-[#171321] mb-1.5">
            Current Class <span className="text-[#B42318]">*</span>
          </label>
          <select
            id="enq-class"
            value={currentClass}
            onChange={(e) => setCurrentClass(e.target.value)}
            className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3.5 py-2.5 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          >
            {CLASS_OPTIONS.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="enq-callback" className="block text-sm font-medium text-[#171321] mb-1.5">
            Preferred Callback Time
          </label>
          <select
            id="enq-callback"
            value={preferredCallbackTime}
            onChange={(e) => setPreferredCallbackTime(e.target.value)}
            className="w-full rounded-lg border border-[#E8E3EF] bg-white px-3.5 py-2.5 text-sm text-[#171321] focus:border-[#5420B8] focus:outline-none focus:ring-2 focus:ring-[#5420B8]/20"
          >
            {CALLBACK_OPTIONS.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4">
        <label className="flex items-start gap-2.5 text-xs text-[#6B6675] cursor-pointer">
          <input
            type="checkbox"
            checked={consentToContact}
            onChange={(e) => setConsentToContact(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#E8E3EF] text-[#5420B8] focus:ring-[#5420B8]"
          />
          <span>
            I consent to SAHAR INSTITUTE contacting me regarding admissions, batch schedules, and counselling via phone call or WhatsApp.
          </span>
        </label>
        {fieldErrors.consentToContact && (
          <p className="mt-1 text-xs text-[#B42318]">{fieldErrors.consentToContact}</p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] disabled:opacity-60 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] focus-visible:ring-offset-2"
        >
          {submitting ? 'Submitting...' : 'Submit Admission Enquiry'}
        </button>
      </div>
    </form>
  );
}
