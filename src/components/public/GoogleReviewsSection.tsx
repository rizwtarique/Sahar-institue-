import React, { useState } from 'react';
import { ExternalLink, MapPin, Star } from 'lucide-react';
import { EditorialKicker } from '../ui/Primitives';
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
      className="bg-[var(--bg)] border-t border-[var(--border)] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <EditorialKicker>Verified Parent &amp; Student Feedback</EditorialKicker>
            <h2
              id="google-reviews-heading"
              className="mt-2.5 font-editorial text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-[1.12] text-[var(--text)] text-balance"
            >
              Google Reviews
            </h2>
            {data.status === 'ok' && data.rating !== null ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                  <Star className="h-4 w-4 fill-[var(--brand-700)] text-[var(--brand-700)]" />
                  {data.rating.toFixed(1)}
                </span>
                {data.totalReviews !== null && (
                  <span>across {data.totalReviews.toLocaleString('en-IN')} Google reviews</span>
                )}
                {data.placeName && (
                  <span className="text-xs text-[var(--text-muted)]">· {data.placeName}</span>
                )}
              </div>
            ) : (
              <p className="mt-2 max-w-xl text-sm text-[var(--text-muted)]">
                {data.status === 'error'
                  ? 'Live Google reviews are temporarily unavailable. You can read verified parent and student reviews directly on Google Maps.'
                  : 'Reviews are displayed directly from our verified Google Maps listing.'}
              </p>
            )}
          </div>

          <a
            href={data.reviewsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ink-underline inline-flex items-center gap-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-[var(--accent-text)] shrink-0"
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>View on Google Maps</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {hasLiveReviews ? (
          <>
            <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {data.reviews.slice(0, 6).map((review) => {
                const isLong = review.text.length > 260;
                const isExpanded = Boolean(expandedIds[review.id]);

                return (
                  <article
                    key={review.id}
                    className="flex flex-col border-t border-[var(--border)] pt-6"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < Math.round(review.rating)
                                ? 'fill-[var(--brand-700)] text-[var(--brand-700)]'
                                : 'text-[var(--border)]'
                            }`}
                          />
                        ))}
                      </div>
                      {review.relativeTime && (
                        <span className="text-xs text-[var(--text-muted)]">{review.relativeTime}</span>
                      )}
                    </div>

                    <div className="mt-3 flex-1">
                      <p
                        className={`text-sm leading-relaxed text-[var(--text)] ${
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
                          className="mt-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Show less' : 'Read more'}
                        </button>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        {review.authorPhotoUri && (
                          <img
                            src={review.authorPhotoUri}
                            alt={review.authorName}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-6 w-6 rounded-full object-cover shrink-0"
                          />
                        )}
                        {review.authorUri ? (
                          <a
                            href={review.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="truncate font-semibold text-[var(--text)] hover:underline"
                          >
                            {review.authorName}
                          </a>
                        ) : (
                          <span className="truncate font-semibold text-[var(--text)]">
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
                          className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline shrink-0"
                        >
                          <span>Google</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="mt-6 text-xs text-[var(--text-muted)]">
              Reviews powered by Google Maps
            </p>
          </>
        ) : (
          <div className="mt-8 border-t border-[var(--border)] pt-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <p className="text-sm text-[var(--text-muted)] max-w-2xl">
              {data.status === 'error'
                ? data.message || 'Unable to fetch live reviews right now.'
                : 'Reviews appear directly from Google Places once connected. We never display synthetic testimonials.'}
            </p>
            <a
              href={data.reviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-press inline-flex shrink-0 items-center gap-2 min-h-[44px] rounded-lg bg-[var(--brand-700)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-600)]"
            >
              <span>Read Google Reviews</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </section>
  );
};
