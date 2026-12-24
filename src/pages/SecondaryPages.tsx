import { useState } from 'react';
import {
  ArrowRight,
  Clock,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { AdmissionEnquiryForm } from '../components/forms/AdmissionEnquiryForm';
import { RevealSection, SafeImage, SectionHeading } from '../components/ui/Primitives';
import { INSTITUTE_CONFIG } from '../lib/config';
import { HERO_MEDIA, INSTITUTE_FAQS } from '../lib/seedData';
import { buildWhatsAppUrl } from '../lib/validation';

/* ---------------- ABOUT PAGE ---------------- */
export function AboutPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="About SAHAR INSTITUTE"
            title="Consistent classroom coaching, without shortcuts"
            description="Located in Batla House, Okhla, Delhi, Sahar Institute focuses on structured offline preparation for IIT-JEE, NEET-UG, and Foundation students."
          />
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <RevealSection className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#171321]">
              Why we stay focused on offline classrooms
            </h2>
            <p className="mt-4 text-[15px] text-[#6B6675] leading-relaxed">
              Preparing for competitive entrance exams takes discipline across hundreds of study days.
              In-person teaching helps faculty read confusion immediately, enforce regular testing
              habits, and give students a focused study community right inside their neighborhood.
            </p>
            <div className="mt-8 space-y-5 divide-y divide-[#E8E3EF] border-t border-b border-[#E8E3EF]">
              {[
                ['01. Concept Before Speed', 'Clear board-level fundamentals precede shortcut tricks and timed mocks.'],
                ['02. Transparent Communication', 'Parents and students receive honest updates without fabricated claims or pressure tactics.'],
                ['03. Structured Revision', 'Scheduled part tests and error-analysis sheets build exam temperament steadily.'],
              ].map(([title, body]) => (
                <div key={title} className="pt-4 pb-4">
                  <h3 className="font-display text-base font-bold text-[#171321]">{title}</h3>
                  <p className="mt-1 text-sm text-[#6B6675]">{body}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admissions')}
              className="mt-8 inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
            >
              <span>Speak with Admissions</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </RevealSection>

          <RevealSection delay={0.08} className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-[#E8E3EF] aspect-16/10">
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
export function AdmissionsPage() {
  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Admissions"
            title="Four straightforward steps to enroll"
            description="Submit an enquiry online to schedule a campus visit or counselling callback for JEE, NEET, or Foundation batches."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-6">
            {[
              ['01', 'Submit Enquiry', 'Share student name, mobile number, target exam, and current class.'],
              ['02', 'Counselling Call', 'Our admissions team confirms schedule, fees, and batch availability.'],
              ['03', 'Campus Visit', 'Meet faculty, inspect classrooms, and complete optional diagnostic review.'],
              ['04', 'Confirm Batch', 'Receive your batch assignment and Student Portal login details.'],
            ].map(([step, title, desc]) => (
              <div key={step} className="rounded-xl border border-[#E8E3EF] bg-white p-5">
                <span className="font-mono text-xs font-medium text-[#5420B8] tabular-nums">{step}</span>
                <h2 className="mt-2 font-display text-base font-bold text-[#171321]">{title}</h2>
                <p className="mt-1.5 text-sm text-[#6B6675] leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7">
            <AdmissionEnquiryForm sourcePage="/admissions" />
          </div>
          <div className="lg:col-span-5">
            <h3 className="font-display text-xl font-bold text-[#171321] mb-4">Admission FAQs</h3>
            <div className="divide-y divide-[#E8E3EF] border-t border-b border-[#E8E3EF]">
              {INSTITUTE_FAQS.slice(0, 4).map((faq) => (
                <div key={faq.question} className="py-4">
                  <p className="font-display text-sm font-semibold text-[#171321]">{faq.question}</p>
                  <p className="mt-1.5 text-xs text-[#6B6675] leading-relaxed">{faq.answer}</p>
                </div>
              ))}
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
  accent?: string;
}

const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal-1',
    title: 'Main Lecture Hall (Representative Visual)',
    caption: 'Bright daylight-lit offline classroom design built for focused seating and board visibility.',
    imageUrl: HERO_MEDIA.classroomWide,
  },
  {
    id: 'gal-2',
    title: 'Academic Study Focus (Representative Visual)',
    caption: 'Editorial student visual representing our JEE and NEET preparation programs.',
    imageUrl: HERO_MEDIA.studentPortrait,
  },
  {
    id: 'gal-3',
    title: 'Doubt-Resolution Desk (Photo Slot Ready)',
    caption: 'Replace this frame with verified photography of your campus doubt counter before launch.',
    accent: 'from-[#F7F3FF] via-[#EDE5FF] to-[#DFD3FF]',
  },
  {
    id: 'gal-4',
    title: 'Reception & Counselling Room (Photo Slot Ready)',
    caption: 'Upload approved campus exterior and entrance photographs in production.',
    accent: 'from-[#FAF8FE] via-[#EDE5FF] to-[#E5DBFF]',
  },
];

export function GalleryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);

  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Campus Gallery"
            title="Inside the learning environment"
            description="Representative visuals are shown here until official Batla House campus photography is approved and uploaded."
          />
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {GALLERY_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightbox(item)}
              className="group text-left rounded-2xl border border-[#E8E3EF] overflow-hidden bg-white hover:border-[#C4B5FD] transition-colors cursor-pointer"
            >
              <div className="aspect-16/10 overflow-hidden bg-[#F7F3FF]">
                {item.imageUrl ? (
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className={`w-full h-full bg-gradient-to-br ${item.accent} flex flex-col items-center justify-center p-6 text-center`}>
                    <GraduationCap className="h-10 w-10 text-[#5420B8]/70 mb-2" aria-hidden="true" />
                    <span className="font-display text-base font-bold text-[#171321]">{item.title}</span>
                  </div>
                )}
              </div>
              <div className="p-5">
                <h2 className="font-display text-base font-bold text-[#171321]">{item.title}</h2>
                <p className="mt-1 text-sm text-[#6B6675]">{item.caption}</p>
              </div>
            </button>
          ))}
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="px-6 py-3 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
          >
            Schedule an In-Person Campus Visit
          </button>
        </div>
      </section>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl overflow-hidden bg-white p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close image preview"
              onClick={() => setLightbox(null)}
              className="absolute right-6 top-6 z-10 h-9 w-9 inline-flex items-center justify-center rounded-lg bg-white/95 border border-[#E8E3EF] text-[#171321] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {lightbox.imageUrl ? (
              <img
                src={lightbox.imageUrl}
                alt={lightbox.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[68vh] object-contain rounded-xl bg-[#F7F3FF]"
              />
            ) : (
              <div className={`w-full aspect-16/10 rounded-xl bg-gradient-to-br ${lightbox.accent} flex items-center justify-center`}>
                <GraduationCap className="h-14 w-14 text-[#5420B8]/70" />
              </div>
            )}
            <div className="pt-4 px-2">
              <p className="font-display text-lg font-bold text-[#171321]">{lightbox.title}</p>
              <p className="mt-1 text-sm text-[#6B6675]">{lightbox.caption}</p>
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
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Contact Us"
            title="Visit or reach the Batla House campus"
            description="Official phone, WhatsApp, email, and verified map embeds are configured via environment variables before launch."
          />
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[#E8E3EF] bg-[#FAF8FE] p-6 space-y-5">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-bold text-[#171321]">Campus Address</h2>
                  <p className="mt-1 text-sm text-[#6B6675]">{INSTITUTE_CONFIG.addressLine}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-bold text-[#171321]">Office Hours</h2>
                  <p className="mt-1 text-sm text-[#6B6675]">{INSTITUTE_CONFIG.officeHours}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="h-5 w-5 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-bold text-[#171321]">Phone</h2>
                  <p className="mt-1 text-sm text-[#6B6675] font-mono tabular-nums">
                    {INSTITUTE_CONFIG.phone || 'Set VITE_INSTITUTE_PHONE before launch'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="h-5 w-5 text-[#5420B8] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-sm font-bold text-[#171321]">Email</h2>
                  <p className="mt-1 text-sm text-[#6B6675]">
                    {INSTITUTE_CONFIG.email || 'Set VITE_INSTITUTE_EMAIL before launch'}
                  </p>
                </div>
              </div>

              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Chat on WhatsApp</span>
                </a>
              )}
            </div>

            <div className="rounded-2xl border border-[#E8E3EF] bg-white p-6">
              <p className="font-display text-sm font-bold text-[#171321]">Map Location Placeholder</p>
              <p className="mt-1.5 text-xs text-[#6B6675] leading-relaxed">
                Embed the verified Google Maps URL for Batla House, Okhla, Delhi once the exact street address and listing are confirmed.
              </p>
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
      </section>
    </div>
  );
}

/* ---------------- PORTALS HUB PAGE ---------------- */
export function PortalsHubPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Protected Portals"
            title="Dedicated workspaces for students and staff"
            description="Role-separated dashboards keep student academic records private and give administrators full control over enquiries and published content."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div className="rounded-2xl border border-[#E8E3EF] bg-white p-7 sm:p-8 flex flex-col justify-between">
              <div>
                <GraduationCap className="h-8 w-8 text-[#5420B8]" aria-hidden="true" />
                <h2 className="mt-4 font-display text-2xl font-bold text-[#171321]">
                  Student Portal
                </h2>
                <p className="mt-2 text-sm text-[#6B6675] leading-relaxed">
                  Check your own attendance log, part-test marks, pending DPPs/assignments, notices,
                  and approved profile preferences. Includes an optional read-only preview mode.
                </p>
              </div>
              <div className="mt-7">
                <button
                  type="button"
                  onClick={() => onNavigate('/student/login')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
                >
                  <span>Open Student Portal</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8E3EF] bg-[#171321] text-white p-7 sm:p-8 flex flex-col justify-between">
              <div>
                <Lock className="h-8 w-8 text-[#C4B5FD]" aria-hidden="true" />
                <h2 className="mt-4 font-display text-2xl font-bold">
                  Admin Dashboard
                </h2>
                <p className="mt-2 text-sm text-[#D6D0E3] leading-relaxed">
                  Review and update admission enquiries, export CSV reports, manage courses, faculty,
                  verified results (with consent check), notices, and enrolled student accounts.
                </p>
              </div>
              <div className="mt-7">
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/login')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
                >
                  <span>Open Admin Login</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
