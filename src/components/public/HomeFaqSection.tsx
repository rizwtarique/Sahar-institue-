import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';
import {
  FAQ_CATEGORIES,
  INSTITUTE_FAQS,
  filterInstituteFaqs,
  type FaqCategory,
} from '../../lib/seedData';
import { EASE_SETTLE, FilterTabs, RevealSection } from '../ui/Primitives';

export function HomeFaqSection() {
  const [activeCategory, setActiveCategory] = useState<'all' | FaqCategory>('all');
  const [expandedIds, setExpandedIds] = useState<string[]>([INSTITUTE_FAQS[0]?.id ?? '']);

  const visibleFaqs = filterInstituteFaqs(INSTITUTE_FAQS, activeCategory);
  const allVisibleExpanded =
    visibleFaqs.length > 0 && visibleFaqs.every((item) => expandedIds.includes(item.id));

  const handleCategoryChange = (nextCategory: 'all' | FaqCategory) => {
    setActiveCategory(nextCategory);
    const nextList = filterInstituteFaqs(INSTITUTE_FAQS, nextCategory);
    if (nextList.length > 0) {
      setExpandedIds([nextList[0].id]);
    }
  };

  const toggleItem = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleExpandAll = () => {
    if (allVisibleExpanded) {
      setExpandedIds([]);
      return;
    }
    setExpandedIds(visibleFaqs.map((item) => item.id));
  };

  const topicEntries = FAQ_CATEGORIES.filter(
    (entry): entry is typeof entry & { value: FaqCategory } => entry.value !== 'all',
  );

  return (
    <section id="faq" className="scroll-mt-16 py-20 lg:py-28 bg-[var(--bg)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left Topic Summary Rail */}
          <RevealSection className="lg:col-span-4 lg:sticky lg:top-24">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">
              Frequently Asked Questions
            </p>
            <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text)] text-balance">
              Clear answers for students and parents
            </h2>
            <p className="mt-3 text-[15px] text-[var(--text-muted)] leading-relaxed">
              Practical details on batch timings, fee structure, merit scholarship testing, and verified student accommodation in Batla House.
            </p>

            <div
              className="mt-8 divide-y divide-[var(--border)] border-t border-b border-[var(--border)]"
              aria-label="FAQ topic quick links"
            >
              {topicEntries.map((topic) => {
                const isSelected = activeCategory === topic.value;
                return (
                  <button
                    key={topic.value}
                    type="button"
                    onClick={() => handleCategoryChange(topic.value)}
                    className={`w-full py-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] ${
                      isSelected
                        ? 'text-[var(--accent-text)]'
                        : 'text-[var(--text)] hover:text-[var(--accent-text)]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{topic.label}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">{topic.summary}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-6">
              <a
                href="#enquire"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap"
              >
                <span>Need specific batch dates? Enquire below</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </RevealSection>

          {/* Right Interactive Accordion */}
          <RevealSection delay={0.06} className="lg:col-span-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <FilterTabs
                ariaLabel="Filter FAQs by category"
                value={activeCategory}
                onChange={handleCategoryChange}
                options={FAQ_CATEGORIES.map((cat) => ({
                  value: cat.value,
                  label: cat.shortLabel,
                }))}
              />

              <button
                type="button"
                onClick={toggleExpandAll}
                className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {allVisibleExpanded ? 'Collapse all' : 'Expand all'}
              </button>
            </div>

            <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {visibleFaqs.map((faq) => {
                const isOpen = expandedIds.includes(faq.id);
                const triggerId = `${faq.id}-trigger`;
                const panelId = `${faq.id}-panel`;

                return (
                  <div key={faq.id}>
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleItem(faq.id)}
                      className="w-full py-5 sm:py-6 flex items-start justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] rounded"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--accent-text)] mb-1">
                          {faq.categoryLabel} · <span className="text-[var(--text-muted)]">{faq.audienceNote}</span>
                        </p>
                        <span className="block font-display text-base sm:text-lg font-semibold text-[var(--text)] leading-snug">
                          {faq.question}
                        </span>
                      </div>
                      <ChevronDown
                        className={`h-5 w-5 text-[var(--text-muted)] shrink-0 mt-1 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[var(--accent-text)]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={triggerId}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: EASE_SETTLE }}
                          className="overflow-hidden"
                        >
                          <div className="pb-6 space-y-2.5 max-w-2xl">
                            <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed">
                              {faq.answer}
                            </p>
                            <p className="text-xs font-semibold text-[var(--accent-text)]">
                              {faq.highlight}
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}
