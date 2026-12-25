import { ArrowLeft, Compass } from 'lucide-react';

interface NotFoundPageProps {
  path: string;
  onNavigate: (path: string) => void;
}

export function NotFoundPage({ path, onNavigate }: NotFoundPageProps) {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="min-h-[calc(100vh-16rem)] bg-[#F7F3FF] hero-grid-surface flex items-center justify-center px-4 py-20"
    >
      <div className="max-w-xl w-full rounded-2xl border border-[#E8E3EF] bg-white p-8 sm:p-10 text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#F7F3FF] border border-[#E2D6FF] text-[#5420B8]">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>

        <p className="font-mono text-sm font-semibold text-[#5420B8] tabular-nums">Error 404</p>
        <h1
          id="not-found-heading"
          className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-[#171321] tracking-tight"
        >
          Page not found
        </h1>
        <p className="mt-3 text-sm sm:text-base text-[#6B6675] leading-relaxed">
          We could not find a page at{' '}
          <span className="font-mono text-xs text-[#171321] break-all">{path}</span>. It may have
          moved, or the address may have a typo.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5420B8] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/courses')}
            className="px-5 py-2.5 rounded-lg border border-[#E8E3EF] bg-white text-sm font-semibold text-[#171321] hover:bg-[#F7F3FF] transition-colors cursor-pointer"
          >
            View Courses
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="px-5 py-2.5 rounded-lg border border-[#E8E3EF] bg-white text-sm font-semibold text-[#171321] hover:bg-[#F7F3FF] transition-colors cursor-pointer"
          >
            Contact Admissions
          </button>
        </div>
      </div>
    </section>
  );
}
