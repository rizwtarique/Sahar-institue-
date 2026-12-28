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
    <section id="faq" className="scroll-mt-16 py-16 lg:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Topic Summary Rail */}
          <RevealSection className="lg:col-span-4 lg:sticky lg:top-24">
            <p className="text-sm font-semibold text-[#5420B8] mb-2">
              Frequently Asked Questions
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#171321] text-balance">
              Clear answers for students and parents
            </h2>
            <p className="mt-3 text-[15px] text-[#6B6675] leading-relaxed">
              Practical details on classroom batch schedules, transparent fees, merit scholarship
              testing, and verified student accommodation near our Batla House campus.
            </p>

            <div
              className="mt-7 divide-y divide-[#E8E3EF] border-t border-b border-[#E8E3EF]"
              aria-label="FAQ topic quick links"
            >
              {topicEntries.map((topic) => {
                const count = filterInstituteFaqs(INSTITUTE_FAQS, topic.value).length;
                const isSelected = activeCategory === topic.value;
                return (
                  <button
                    key={topic.value}
                    type="button"
                    onClick={() => handleCategoryChange(topic.value)}
                    className={`w-full py-3.5 px-3 flex items-start justify-between gap-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] ${
                      isSelected ? 'bg-[#FAF8FE]' : 'hover:bg-[#FAF8FE]/70'
                    }`}
                  >
                    <div>
                      <p
                        className={`font-display text-sm font-bold ${
                          isSelected ? 'text-[#5420B8]' : 'text-[#171321]'
                        }`}
                      >
                        {topic.label}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B6675]">{topic.summary}</p>
                    </div>
                    <span className="font-mono text-xs text-[#6B6675] tabular-nums shrink-0 pt-0.5">
                      0{count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6">
              <a
                href="#enquire"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5420B8] hover:text-[#6D28D9] transition-colors whitespace-nowrap"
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

              <div className="flex items-center justify-between sm:justify-end gap-4 text-xs">
                <span className="text-[#6B6675] font-mono tabular-nums whitespace-nowrap">
                  {visibleFaqs.length} {visibleFaqs.length === 1 ? 'question' : 'questions'}
                </span>
                <button
                  type="button"
                  onClick={toggleExpandAll}
                  className="font-semibold text-[#5420B8] hover:text-[#6D28D9] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] rounded"
                >
                  {allVisibleExpanded ? 'Collapse all' : 'Expand all'}
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#E8E3EF] border-t border-b border-[#E8E3EF]">
              {visibleFaqs.map((faq, idx) => {
                const isOpen = expandedIds.includes(faq.id);
                const triggerId = `${faq.id}-trigger`;
                const panelId = `${faq.id}-panel`;
                const itemNumber = String(idx + 1).padStart(2, '0');

                return (
                  <div key={faq.id}>
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleItem(faq.id)}
                      className="w-full py-5 flex items-start justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5420B8] rounded"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <span className="font-mono text-xs font-medium text-[#5420B8] tabular-nums pt-1 shrink-0">
                          {itemNumber}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6675] mb-1">
                            <span className="font-medium text-[#5420B8]">{faq.categoryLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{faq.audienceNote}</span>
                          </div>
                          <span className="block font-display text-base sm:text-[17px] font-semibold text-[#171321] leading-snug">
                            {faq.question}
                          </span>
                        </div>
                      </div>
                      <ChevronDown
                        className={`h-5 w-5 text-[#6B6675] shrink-0 mt-1 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#5420B8]' : ''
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
                          <div className="pl-8 sm:pl-9 pb-6 space-y-3">
                            <p className="text-sm sm:text-[15px] text-[#6B6675] leading-relaxed max-w-2xl">
                              {faq.answer}
                            </p>
                            <div className="rounded-lg border border-[#E8E3EF] bg-[#FAF8FE] px-3.5 py-2.5 text-xs font-medium text-[#171321] max-w-2xl">
                              <span className="text-[#5420B8] font-semibold">Key point: </span>
                              {faq.highlight}
                            </div>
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
