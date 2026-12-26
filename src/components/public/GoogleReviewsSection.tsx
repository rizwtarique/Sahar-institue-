import React, { useState } from 'react';
import { ExternalLink, MapPin, Star } from 'lucide-react';
import type { GoogleReviewsPayload } from '../../lib/advancedTypes';

interface GoogleReviewsSectionProps {
  data: GoogleReviewsPayload | null | undefined;
}

export const GoogleReviewsSection: React.FC<GoogleReviewsSectionProps> = ({ data }) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  if (!data || !data.visible || data.status === 'hidden') return null;

  const hasLiveReviews = data.status === 'ok' && data.reviews.length > 0;

  return (
    <section
      aria-labelledby="google-reviews-heading"
      className="border-t border-purple-100 bg-[#F7F3FF]/60 py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5420B8]">
              Verified Student &amp; Parent Feedback
            </p>
            <h2
              id="google-reviews-heading"
              className="mt-1.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#171321] sm:text-3xl"
            >
              Google Reviews
            </h2>
            {data.status === 'ok' && data.rating !== null ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#3F3A4D]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#171321]">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {data.rating.toFixed(1)}
                </span>
                {data.totalReviews !== null && (
                  <span>across {data.totalReviews.toLocaleString('en-IN')} Google reviews</span>
                )}
                {data.placeName && (
                  <span className="text-xs text-[#6B6578]">· {data.placeName}</span>
                )}
              </div>
            ) : (
              <p className="mt-2 max-w-xl text-sm text-[#4F4A5C]">
                {data.status === 'error'
                  ? 'Live Google reviews are temporarily unavailable. You can read verified parent and student reviews directly on Google Maps.'
                  : 'Read genuine reviews from families and students at SAHAR Institute on Google Maps.'}
              </p>
            )}
          </div>

          <a
            href={data.reviewsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#5420B8]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#5420B8] shadow-xs transition hover:border-[#5420B8] hover:bg-[#F5F1FF]"
          >
            <MapPin className="h-4 w-4" />
            <span>View on Google</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {hasLiveReviews ? (
          <>
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.reviews.slice(0, 6).map((review) => {
                const initials =
                  review.authorName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('') || 'G';
                const isLong = review.text.length > 260;
                const isExpanded = Boolean(expandedIds[review.id]);

                return (
                  <article
                    key={review.id}
                    className="flex flex-col rounded-xl border border-purple-100 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-4 w-4 ${
                              i < Math.round(review.rating)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-gray-200'
                            }`}
                          />
                        ))}
                      </div>
                      {review.relativeTime && (
                        <span className="text-xs text-[#6B6578]">{review.relativeTime}</span>
                      )}
                    </div>
                    <div className="mt-3 flex-1">
                      <p
                        className={`text-sm leading-relaxed text-[#332E40] ${
                          isLong && !isExpanded ? 'line-clamp-6' : ''
                        }`}
                      >
                        {review.text}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [review.id]: !isExpanded }))
                          }
                          className="mt-1.5 text-xs font-semibold text-[#5420B8] hover:underline"
                        >
                          {isExpanded ? 'Show less' : 'Read more'}
                        </button>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {review.authorPhotoUri ? (
                          <img
                            src={review.authorPhotoUri}
                            alt={review.authorName}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-7 w-7 rounded-full object-cover shrink-0 border border-purple-100"
                          />
                        ) : (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F1FF] text-[11px] font-bold text-[#5420B8] shrink-0">
                            {initials}
                          </span>
                        )}
                        {review.authorUri ? (
                          <a
                            href={review.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="truncate text-xs font-semibold text-[#171321] hover:text-[#5420B8]"
                          >
                            {review.authorName}
                          </a>
                        ) : (
                          <span className="truncate text-xs font-semibold text-[#171321]">
                            {review.authorName}
                          </span>
                        )}
                      </div>
                      {review.googleMapsUri && (
                        <a
                          href={review.googleMapsUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View review by ${review.authorName} on Google Maps`}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5420B8] hover:underline shrink-0"
                        >
                          Google <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="mt-4 text-right text-[11px] text-[#6B6578]">
              Reviews powered by Google Maps
            </p>
          </>
        ) : (
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-[#5420B8]/25 bg-white/80 p-6 sm:flex-row sm:items-center">
            <div className="text-sm text-[#4F4A5C]">
              <p className="font-semibold text-[#171321]">Verified Google listing</p>
              <p className="mt-0.5">
                {data.status === 'error'
                  ? data.message || 'Unable to fetch live reviews right now.'
                  : 'Reviews are shown directly from Google Places once connected. We never display synthetic or unverified testimonials.'}
              </p>
            </div>
            <a
              href={data.reviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#5420B8] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#431896]"
            >
              <span>Read Google Reviews</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>
    </section>
  );
};
