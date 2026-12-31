import { filterVerifiedAchievers, sortResultsList } from './validation';
import type { PublicResult } from './types';

export interface AchieverGalleryItem {
  id: string;
  image: string;
  text: string;
  description: string;
  alt: string;
  program: 'JEE' | 'NEET';
  examYear: number;
  rankOrScore: string;
  initials: string;
}

export function makeAchieverInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'SI'
  );
}

export function buildAchieverGalleryTitle(
  item: Pick<PublicResult, 'studentDisplayName' | 'rankOrScore'>,
): string {
  const name = (item.studentDisplayName || '').trim();
  const score = (item.rankOrScore || '').trim();
  if (name && score) return `${name} · ${score}`;
  return name || score || 'SAHAR Achiever';
}

export function buildAchieverGalleryDescription(
  item: Pick<
    PublicResult,
    'program' | 'examYear' | 'percentile' | 'course' | 'streamNote' | 'achievementTitle' | 'achievement' | 'successStory'
  >,
): string {
  const metaParts = [`${item.program} ${item.examYear}`];
  const percentile = (item.percentile || '').trim();
  const track = (item.course || item.streamNote || '').trim();
  if (percentile) metaParts.push(percentile);
  if (track) metaParts.push(track);

  const story = (item.achievementTitle || item.achievement || item.successStory || '').trim();
  if (story) {
    const clipped = story.length > 120 ? `${story.slice(0, 117).trimEnd()}...` : story;
    return `${metaParts.join(' · ')} — "${clipped}"`;
  }
  return `${metaParts.join(' · ')} · Verified SAHAR Institute Outcome`;
}

export function isFallbackGalleryImage(imageUrl: string): boolean {
  return imageUrl.startsWith('fallback:');
}

export function mapAchieversToGalleryItems(results: PublicResult[]): AchieverGalleryItem[] {
  const verified = sortResultsList(filterVerifiedAchievers(results));
  return verified.map((item) => {
    const resolvedImage =
      (item.photoDetailUrl || '').trim() ||
      (item.photoUrl || '').trim() ||
      (item.photoThumbUrl || '').trim() ||
      `fallback:${item.id}`;

    return {
      id: item.id,
      image: resolvedImage,
      text: buildAchieverGalleryTitle(item),
      description: buildAchieverGalleryDescription(item),
      alt: `${item.studentDisplayName} — ${item.program} ${item.examYear} Achiever (${item.rankOrScore})`,
      program: item.program,
      examYear: item.examYear,
      rankOrScore: item.rankOrScore,
      initials: makeAchieverInitials(item.studentDisplayName),
    };
  });
}

export function getGalleryThemeTextColor(isDark: boolean): string {
  return isDark ? '#FCF5F9' : '#1F1A17';
}
