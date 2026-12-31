import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  X,
  Youtube,
} from 'lucide-react';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import { CounsellingBookingForm } from '../components/forms/CounsellingBookingForm';
import { ProspectusBanner } from '../components/public/ProspectusBanner';
import {
  MagneticWrapper,
  MarkerHighlight,
  RevealSection,
  SafeImage,
  SectionHeading,
} from '../components/ui/Primitives';
import { DawnBackground } from '../components/ui/DawnUI';
import { INSTITUTE_CONFIG } from '../lib/config';
import { CAMPUS_PHOTOS, HERO_MEDIA, INSTITUTE_FAQS, getAdmissionsPreviewFaqs } from '../lib/seedData';
import { buildWhatsAppUrl } from '../lib/validation';
import type { ProspectusRecord } from '../lib/advancedTypes';

/* ---------------- ABOUT PAGE ---------------- */
export function AboutPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="About SAHAR INSTITUTE"
            title={
              <>
                Consistent <MarkerHighlight>classroom coaching</MarkerHighlight>, without shortcuts
              </>
            }
            description="Located in Batla House, Okhla, Delhi, Sahar Institute focuses on structured offline preparation for IIT-JEE and NEET-UG students (Classes 11, 12 & Droppers)."
          />
        </div>
      </DawnBackground>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <RevealSection className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[var(--text)]">
              Why we stay focused on offline classrooms
            </h2>
            <p className="mt-4 text-[15px] text-[var(--text-muted)] leading-relaxed">
              Preparing for competitive entrance exams takes discipline across hundreds of study days.
              In-person teaching helps faculty read confusion immediately, enforce regular testing
              habits, and give students a focused study community right inside their neighborhood.
            </p>
            <div className="mt-8 space-y-5 divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {[
                ['01. Concept Before Speed', 'Clear board-level fundamentals precede shortcut tricks and timed mocks.'],
                ['02. Transparent Communication', 'Parents and students receive honest updates without fabricated claims or pressure tactics.'],
                ['03. Structured Revision', 'Scheduled part tests and error-analysis sheets build exam temperament steadily.'],
              ].map(([title, body]) => (
                <div key={title} className="pt-4 pb-4">
                  <h3 className="font-display text-base font-bold text-[var(--text)]">{title}</h3>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">{body}</p>
                </div>
              ))}
            </div>
            <MagneticWrapper strength={4}>
              <button
                type="button"
                onClick={() => onNavigate('/admissions')}
                className="btn-press mt-8 min-h-[44px] inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-sm font-semibold hover:bg-[var(--sun-300)] cursor-pointer"
              >
                <span>Speak with Admissions</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </MagneticWrapper>
          </RevealSection>

          <RevealSection delay={0.08} className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-[var(--border)] aspect-16/10 bg-[var(--surface-raised)]">
              <SafeImage
                src={HERO_MEDIA.classroomWide}
                alt="Modern offline classroom interior at SAHAR INSTITUTE"
                className="w-full h-full object-cover"
              />
            </div>
          </RevealSection>
        </div>
      </section>
    </div>
  );
}

/* ---------------- ADMISSIONS PAGE ---------------- */
export function AdmissionsPage({ prospectus }: { prospectus?: ProspectusRecord | null }) {
  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Admissions"
            title={
              <>
                Four straightforward steps to <MarkerHighlight>enroll</MarkerHighlight>
              </>
            }
            description="Submit an enquiry online to schedule a campus visit or counselling callback for JEE and NEET batches (Classes 11, 12 & Droppers)."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-6">
            {[
              ['01', 'Submit Enquiry', 'Share student name, mobile number, target exam, and current class.'],
              ['02', 'Counselling Call', 'Our admissions team confirms schedule, fees, and batch availability.'],
              ['03', 'Campus Visit', 'Meet faculty, inspect classrooms, and complete optional diagnostic review.'],
              ['04', 'Confirm Batch', 'Receive your batch assignment, timetable, and classroom study materials.'],
            ].map(([step, title, desc]) => (
              <div key={step} className="editorial-card-lift rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <span className="inline-flex h-6 px-2 items-center rounded bg-[var(--sun-500)] font-mono text-xs font-bold text-[var(--ink-950)] tabular-nums">
                  {step}
                </span>
                <h2 className="mt-3 font-display text-base font-bold text-[var(--text)]">{title}</h2>
                <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </DawnBackground>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {prospectus && prospectus.published && !prospectus.isArchived && (
            <ProspectusBanner prospectus={prospectus} compact />
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7 space-y-8">
              <AdmissionEnquiryForm sourcePage="/admissions" />
              <CounsellingBookingForm />
            </div>
            <div className="lg:col-span-5">
              <h3 className="font-display text-xl font-bold text-[var(--text)] mb-4">Admission FAQs</h3>
              <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
                {getAdmissionsPreviewFaqs(INSTITUTE_FAQS).map((faq) => (
                  <div key={faq.id} className="py-4">
                    <p className="text-[11px] font-semibold text-[var(--accent-text)] mb-1">
                      {faq.categoryLabel} · {faq.audienceNote}
                    </p>
                    <p className="font-display text-sm font-semibold text-[var(--text)]">{faq.question}</p>
                    <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------------- GALLERY PAGE ---------------- */
interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  imageUrl?: string;
}

const GALLERY_ITEMS: GalleryItem[] = CAMPUS_PHOTOS;

export function GalleryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const lightbox = lightboxIndex !== null ? GALLERY_ITEMS[lightboxIndex] : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % GALLERY_ITEMS.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex]);

  const showPrev = () =>
    setLightboxIndex((prev) =>
      prev === null ? null : (prev - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length,
    );
  const showNext = () =>
    setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % GALLERY_ITEMS.length));

  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Campus Gallery"
            title={
              <>
                Inside the <MarkerHighlight>Batla House campus</MarkerHighlight>
              </>
            }
            description="Real photographs from our offline study spaces and campus in Batla House, Okhla for JEE and NEET batches (Classes 11, 12 & Droppers)."
          />
        </div>
      </DawnBackground>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {GALLERY_ITEMS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="editorial-card-lift group text-left rounded-2xl border border-[var(--border)] overflow-hidden bg-[var(--surface)] hover:border-[var(--sun-500)] cursor-pointer"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[var(--surface-raised)]">
                {item.imageUrl ? (
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  />
                ) : (
                  <div className="w-full h-full bg-[var(--surface-raised)] flex flex-col items-center justify-center p-6 text-center">
                    <GraduationCap className="h-10 w-10 text-[var(--accent-text)] mb-2" aria-hidden="true" />
                    <span className="font-display text-base font-bold text-[var(--text)]">{item.title}</span>
                  </div>
                )}
              </div>
              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-text)] tabular-nums">
                  Photo {String(idx + 1).padStart(2, '0')} / {String(GALLERY_ITEMS.length).padStart(2, '0')}
                </p>
                <h2 className="mt-1 font-display text-base font-bold text-[var(--text)]">{item.title}</h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{item.caption}</p>
              </div>
            </button>
          ))}
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 flex justify-center">
          <MagneticWrapper strength={4}>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="btn-press min-h-[44px] px-6 py-3 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-sm font-semibold hover:bg-[var(--sun-300)] cursor-pointer"
            >
              Schedule an In-Person Campus Visit
            </button>
          </MagneticWrapper>
        </div>
      </section>

      {lightbox && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close image preview"
              onClick={() => setLightboxIndex(null)}
              className="btn-press absolute right-6 top-6 z-10 h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg bg-[var(--surface)]/95 border border-[var(--border)] text-[var(--text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Previous campus photo"
              onClick={showPrev}
              className="btn-press absolute left-6 top-1/2 -translate-y-1/2 z-10 h-10 w-10 inline-flex items-center justify-center rounded-lg bg-[var(--surface)]/92 border border-[var(--border)] text-[var(--text)] cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Next campus photo"
              onClick={showNext}
              className="btn-press absolute right-6 top-1/2 -translate-y-1/2 z-10 h-10 w-10 inline-flex items-center justify-center rounded-lg bg-[var(--surface)]/92 border border-[var(--border)] text-[var(--text)] cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            {lightbox.imageUrl ? (
              <img
                src={lightbox.imageUrl}
                alt={lightbox.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[68vh] object-contain rounded-xl bg-[var(--surface-raised)]"
              />
            ) : (
              <div className="w-full aspect-16/10 rounded-xl bg-[var(--surface-raised)] flex items-center justify-center">
                <GraduationCap className="h-14 w-14 text-[var(--accent-text)]" />
              </div>
            )}
            <div className="pt-4 px-2 flex items-center justify-between gap-4">
              <div>
                <p className="font-display text-lg font-bold text-[var(--text)]">{lightbox.title}</p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{lightbox.caption}</p>
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                {lightboxIndex + 1} / {GALLERY_ITEMS.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- CONTACT PAGE ---------------- */
export function ContactPage() {
  const waUrl = INSTITUTE_CONFIG.whatsapp
    ? buildWhatsAppUrl(
        INSTITUTE_CONFIG.whatsapp,
        'Hello Sahar Institute, I would like directions and admission counselling details.',
      )
    : '';

  return (
    <div className="bg-[var(--bg)] text-[var(--text)]">
      <DawnBackground className="bg-[var(--surface-raised)] border-b border-[var(--border)] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            as="h1"
            kicker="Contact Us"
            title={
              <>
                Visit or reach the{' '}
                <MarkerHighlight>Batla House campus</MarkerHighlight>
              </>
            }
            description="Call, email, or message our admissions desk directly on WhatsApp to confirm batch schedules and visit timings."
          />
        </div>
      </DawnBackground>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-6 space-y-5">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Campus Address</h2>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">{INSTITUTE_CONFIG.addressLine}</p>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Exact building / street number &amp; PIN code:{' '}
                      <span className="font-mono font-bold text-[#8E1F74] dark:text-[#E69EC9]">[TO CONFIRM]</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="h-5 w-5 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Office Hours</h2>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">{INSTITUTE_CONFIG.officeHours}</p>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Exact daily opening / closing times:{' '}
                      <span className="font-mono font-bold text-[#8E1F74] dark:text-[#E69EC9]">[TO CONFIRM]</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Office Telephone</h2>
                    <a
                      href={`tel:${INSTITUTE_CONFIG.officePhone.replace(/[^0-9+]/g, '')}`}
                      className="mt-1 inline-block text-sm font-medium text-[var(--text)] hover:underline font-mono tabular-nums"
                    >
                      {INSTITUTE_CONFIG.officePhone}
                    </a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Mobile &amp; WhatsApp</h2>
                    <a
                      href={`tel:${INSTITUTE_CONFIG.phone.replace(/\s+/g, '')}`}
                      className="mt-1 inline-block text-sm font-medium text-[var(--text)] hover:underline font-mono tabular-nums"
                    >
                      {INSTITUTE_CONFIG.phone}
                    </a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="h-5 w-5 text-[var(--accent-text)] dark:text-[var(--sun-500)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text)]">Email</h2>
                    <a
                      href={`mailto:${INSTITUTE_CONFIG.email}`}
                      className="mt-1 inline-block text-sm font-medium text-[var(--text)] hover:underline break-all"
                    >
                      {INSTITUTE_CONFIG.email}
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-sm font-semibold hover:opacity-95"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Chat on WhatsApp</span>
                    </a>
                  )}
                  <a
                    href={INSTITUTE_CONFIG.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-press inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text)] hover:border-[var(--sun-500)]"
                  >
                    <Youtube className="h-4 w-4 text-[var(--danger)]" aria-hidden="true" />
                    <span>YouTube</span>
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 flex items-center justify-between gap-4">
                <div>
                  <p className="font-display text-sm font-bold text-[var(--text)]">Visit Batla House Campus</p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Open exact pin directions on Google Maps or inspect the map below.
                  </p>
                </div>
                <a
                  href={INSTITUTE_CONFIG.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] whitespace-nowrap shrink-0"
                >
                  <span>Directions</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <AdmissionEnquiryForm
                sourcePage="/contact"
                heading="Send a message to admissions"
                subheading="Leave your number and preferred callback window. Our desk responds directly without automated spam."
              />
            </div>
          </div>

          {/* Dedicated Campus Location Map on /contact */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text)]">
                  Campus Location Map — Batla House, Okhla
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Call {INSTITUTE_CONFIG.officePhone} or WhatsApp {INSTITUTE_CONFIG.phone} before visiting for
                  counselling slots.
                </p>
              </div>
              <a
                href={INSTITUTE_CONFIG.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg bg-[#8E1F74] hover:bg-[#B74F8E] text-white text-xs font-semibold self-start sm:self-auto"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] h-72 sm:h-80">
              <iframe
                title="SAHAR INSTITUTE Campus Map — Batla House, Okhla, New Delhi"
                src={INSTITUTE_CONFIG.mapsEmbedUrl}
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
