import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, MessageCircle, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { INSTITUTE_CONFIG } from '../../lib/config';
import {
  buildEnquiryWhatsAppMessage,
  buildWhatsAppUrl,
  enquirySchema,
} from '../../lib/validation';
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

function triggerExternalLink(href: string) {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

const FIELD_CLASS =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25';

export function AdmissionEnquiryForm({
  defaultProgram = 'JEE',
  sourcePage = '/',
  compact = false,
  heading = 'Request Admission Counselling',
  subheading = 'Fill in your details below to send your enquiry straight to our Batla House admissions team on WhatsApp.',
}: AdmissionEnquiryFormProps) {
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [program, setProgram] = useState<ProgramType>(defaultProgram);
  const [currentClass, setCurrentClass] = useState('Class 11');
  const [preferredCallbackTime, setPreferredCallbackTime] = useState(CALLBACK_OPTIONS[2]);
  const [consentToContact, setConsentToContact] = useState(false);
  const [website, setWebsite] = useState('');

  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{
    id: string | null;
    studentName: string;
    program: ProgramType;
    message: string;
    waUrl: string;
    saveState: 'saving' | 'saved' | 'error';
    saveError?: string;
    payload: {
      studentName: string;
      parentName: string;
      phone: string;
      program: ProgramType;
      currentClass: string;
      preferredCallbackTime: string;
      consentToContact: true;
      sourcePage: string;
      website: string;
    };
  } | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setProgram(defaultProgram);
  }, [defaultProgram]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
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

    if (website.trim().length > 0) {
      return;
    }

    const message = buildEnquiryWhatsAppMessage({
      studentName: parsed.data.studentName,
      parentName: parsed.data.parentName,
      phone: parsed.data.phone,
      program: parsed.data.program,
      currentClass: parsed.data.currentClass,
      preferredCallbackTime: parsed.data.preferredCallbackTime,
      sourcePage,
    });

    const waUrl = INSTITUTE_CONFIG.whatsapp
      ? buildWhatsAppUrl(INSTITUTE_CONFIG.whatsapp, message)
      : '';

    if (!waUrl) {
      setFormError('WhatsApp number is unavailable right now. Please call our office directly.');
      return;
    }

    const payload = {
      studentName: parsed.data.studentName,
      parentName: parsed.data.parentName,
      phone: parsed.data.phone,
      program: parsed.data.program,
      currentClass: parsed.data.currentClass,
      preferredCallbackTime: parsed.data.preferredCallbackTime,
      consentToContact: true as const,
      sourcePage,
      website,
    };

    setCopied(false);
    setSubmittedInfo({
      id: null,
      studentName: parsed.data.studentName,
      program: parsed.data.program,
      message,
      waUrl,
      saveState: 'saving',
      payload,
    });

    triggerExternalLink(waUrl);

    void persistEnquiryToDesk(payload);
  };

  const persistEnquiryToDesk = async (payload: {
    studentName: string;
    parentName: string;
    phone: string;
    program: ProgramType;
    currentClass: string;
    preferredCallbackTime: string;
    consentToContact: true;
    sourcePage: string;
    website: string;
  }) => {
    try {
      const res = await api.submitEnquiry(payload);
      if (!mountedRef.current) return;
      setSubmittedInfo((prev) =>
        prev
          ? {
              ...prev,
              id: res?.enquiry?.id ?? prev.id,
              saveState: 'saved',
              saveError: undefined,
            }
          : prev,
      );
    } catch (err) {
      if (!mountedRef.current) return;
      setSubmittedInfo((prev) =>
        prev
          ? {
              ...prev,
              saveState: 'error',
              saveError: (err as Error)?.message || 'Could not record enquiry on Admissions Desk.',
            }
          : prev,
      );
    }
  };

  const handleCopyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => {
        if (mountedRef.current) setCopied(false);
      }, 2500);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  };

  if (submittedInfo) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 text-[var(--success)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-xl font-bold text-[var(--text)]">
              Enquiry ready on WhatsApp
            </h3>
            <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
              Thank you,{' '}
              <span className="font-semibold text-[var(--text)]">{submittedInfo.studentName}</span>.
              Your {submittedInfo.program} enquiry has been prepared for{' '}
              <span className="font-mono text-xs text-[var(--text)] tabular-nums">
                {INSTITUTE_CONFIG.phone}
              </span>
              . Tap <strong>Open WhatsApp Now</strong> if it did not launch automatically, then
              press Send in WhatsApp.
              {submittedInfo.id && (
                <>
                  {' '}
                  Reference:{' '}
                  <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
                    {submittedInfo.id}
                  </span>
                </>
              )}
            </p>

            {submittedInfo.saveState === 'error' && (
              <div
                role="alert"
                className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-3.5 py-2.5 text-xs text-[var(--text)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
                  <span>
                    WhatsApp message is ready, but saving a copy to our Admissions Desk failed (
                    {submittedInfo.saveError}). Please send on WhatsApp or retry saving.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedInfo((prev) =>
                      prev ? { ...prev, saveState: 'saving', saveError: undefined } : prev,
                    );
                    void persistEnquiryToDesk(submittedInfo.payload);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-semibold text-[var(--text)] hover:border-[var(--sun-500)] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry Save
                </button>
              </div>
            )}

            <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 text-xs text-[var(--text)] font-sans leading-relaxed">
              {submittedInfo.message}
            </pre>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href={submittedInfo.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Open WhatsApp Now</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopyMessage(submittedInfo.message)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy Message</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedInfo(null);
                  setStudentName('');
                  setParentName('');
                  setPhone('');
                  setConsentToContact(false);
                }}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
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
      className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'}`}
    >
      <div className="mb-5">
        <h3 className="font-display text-xl font-bold text-[var(--text)]">{heading}</h3>
        <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">{subheading}</p>
      </div>

      {/* Honeypot field */}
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
        <div role="alert" className="mb-4 rounded-lg border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-3.5 py-2.5 text-sm text-[var(--danger)]">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="enq-student-name" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Student Name <span className="text-[var(--danger)]">*</span>
          </label>
          <input
            id="enq-student-name"
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Full name"
            className={FIELD_CLASS}
          />
          {fieldErrors.studentName && (
            <p className="mt-1 text-xs text-[var(--danger)]">{fieldErrors.studentName}</p>
          )}
        </div>

        <div>
          <label htmlFor="enq-parent-name" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Parent / Guardian Name
          </label>
          <input
            id="enq-parent-name"
            type="text"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Optional"
            className={FIELD_CLASS}
          />
        </div>

        <div>
          <label htmlFor="enq-phone" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Mobile Number <span className="text-[var(--danger)]">*</span>
          </label>
          <input
            id="enq-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit Indian number"
            className={`${FIELD_CLASS} tabular-nums`}
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-[var(--danger)]">{fieldErrors.phone}</p>
          )}
        </div>

        <div>
          <label htmlFor="enq-program" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Interested Program <span className="text-[var(--danger)]">*</span>
          </label>
          <select
            id="enq-program"
            value={program}
            onChange={(e) => setProgram(e.target.value as ProgramType)}
            className={FIELD_CLASS}
          >
            <option value="JEE">IIT-JEE (Main &amp; Advanced)</option>
            <option value="NEET">NEET-UG (Medical)</option>
          </select>
        </div>

        <div>
          <label htmlFor="enq-class" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Current Class <span className="text-[var(--danger)]">*</span>
          </label>
          <select
            id="enq-class"
            value={currentClass}
            onChange={(e) => setCurrentClass(e.target.value)}
            className={FIELD_CLASS}
          >
            {CLASS_OPTIONS.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="enq-callback" className="block text-sm font-medium text-[var(--text)] mb-1.5">
            Preferred Callback Time
          </label>
          <select
            id="enq-callback"
            value={preferredCallbackTime}
            onChange={(e) => setPreferredCallbackTime(e.target.value)}
            className={FIELD_CLASS}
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
        <label className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={consentToContact}
            onChange={(e) => setConsentToContact(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--sun-500)]"
          />
          <span>
            I consent to SAHAR INSTITUTE contacting me regarding admissions, batch schedules, and counselling via phone call or WhatsApp.
          </span>
        </label>
        {fieldErrors.consentToContact && (
          <p className="mt-1 text-xs text-[var(--danger)]">{fieldErrors.consentToContact}</p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#15803D] text-white text-sm font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>Send Enquiry on WhatsApp</span>
        </button>
        <span className="text-xs text-[var(--text-muted)]">
          Opens WhatsApp ({INSTITUTE_CONFIG.phone}) with your details pre-filled.
        </span>
      </div>
    </form>
  );
}
