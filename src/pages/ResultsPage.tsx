import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { FilterTabs, RevealSection, SectionHeading } from '../components/ui/Primitives';
import type { PublicResult } from '../lib/types';

interface ResultsPageProps {
  results: PublicResult[];
  onNavigate: (path: string) => void;
}

export function ResultsPage({ results, onNavigate }: ResultsPageProps) {
  const [filter, setFilter] = useState<'ALL' | 'JEE' | 'NEET'>('ALL');
  const filtered = filter === 'ALL' ? results : results.filter((r) => r.program === filter);

  return (
    <div className="bg-white">
      <section className="bg-[#F7F3FF] hero-grid-surface border-b border-[#E8E3EF] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeading
            kicker="Verified Results"
            title="Student achievements & verification policy"
            description="SAHAR INSTITUTE publishes student ranks and scores only after supporting evidence and student/guardian permission are confirmed."
            action={
              results.length > 0 ? (
                <FilterTabs
                  ariaLabel="Filter results by exam"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: 'ALL', label: 'All' },
                    { value: 'JEE', label: 'JEE' },
                    { value: 'NEET', label: 'NEET' },
                  ]}
                />
              ) : undefined
            }
          />
        </div>
      </section>

      <section className="py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((item, idx) => (
                <RevealSection key={item.id} delay={idx * 0.04}>
                  <article className="h-full rounded-2xl border border-[#E8E3EF] bg-white p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#6B6675]">
                        <span className="font-semibold text-[#5420B8]">{item.program}</span>
                        <span className="font-mono tabular-nums">{item.examYear}</span>
                      </div>
                      <p className="mt-4 font-display text-2xl font-bold text-[#171321] tabular-nums">
                        {item.rankOrScore}
                      </p>
                      <h2 className="mt-2 font-display text-lg font-bold text-[#171321]">
                        {item.studentDisplayName}
                      </h2>
                      <p className="mt-1 text-sm text-[#6B6675]">{item.achievement}</p>
                      <p className="mt-2 text-xs text-[#6B6675]">{item.streamNote}</p>
                    </div>
                    <div className="mt-5 pt-4 border-t border-[#E8E3EF] flex items-center gap-2 text-xs text-[#171321]">
                      <ShieldCheck className="h-4 w-4 text-[#5420B8]" aria-hidden="true" />
                      <span>Evidence &amp; consent confirmed</span>
                    </div>
                  </article>
                </RevealSection>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E8E3EF] bg-[#FAF8FE] p-8 sm:p-10 max-w-3xl">
              <div className="flex items-start gap-4">
                <ShieldCheck className="h-6 w-6 text-[#5420B8] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#171321]">
                    Verified results are published after confirmation
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-[#6B6675] leading-relaxed">
                    No student results are currently listed publicly. Every rank, percentile, or
                    score card published on this page must pass two checks: verified supporting
                    evidence and written student/guardian permission.
                  </p>
                  <p className="mt-3 text-sm text-[#6B6675]">
                    Parents and students are welcome to visit our Batla House campus to discuss
                    teaching methodology, periodic testing, and academic tracking in person.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-12 rounded-2xl bg-[#171321] text-white p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h3 className="font-display text-xl font-bold">Ready to begin your preparation?</h3>
              <p className="mt-1 text-sm text-[#D6D0E3]">
                Book a campus counselling session at Batla House, Okhla to discuss the right track.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admissions')}
              className="px-6 py-3 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6D28D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enquire Now
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
