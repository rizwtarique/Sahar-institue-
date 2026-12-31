export interface ResultStoryMeta {
  course?: string;
  academicSession?: string;
  achievementTitle?: string;
  achievementBadge?: string;
  successStory?: string;
  preparationJourney?: string;
}

const META_PREFIX = '<!--SAHAR_STORY_META:';
const META_SUFFIX = '-->';
const META_PATTERN = /\s*<!--SAHAR_STORY_META:([\s\S]*?)-->\s*$/;

const META_KEYS: Array<keyof ResultStoryMeta> = [
  'course',
  'academicSession',
  'achievementTitle',
  'achievementBadge',
  'successStory',
  'preparationJourney',
];

function sanitizeMeta(meta: Partial<ResultStoryMeta> | null | undefined): ResultStoryMeta {
  const clean: ResultStoryMeta = {};
  if (!meta) return clean;
  for (const key of META_KEYS) {
    const val = meta[key];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.length > 0) {
        clean[key] = trimmed;
      }
    }
  }
  return clean;
}

export function decodeAchievementStoryMeta(rawAchievement: unknown): {
  plainAchievement: string;
  meta: ResultStoryMeta;
} {
  const raw = typeof rawAchievement === 'string' ? rawAchievement : String(rawAchievement ?? '');
  const match = raw.match(META_PATTERN);
  if (!match) {
    return { plainAchievement: raw.trim(), meta: {} };
  }

  const plainAchievement = raw.slice(0, match.index ?? 0).trim();
  const jsonPayload = match[1]?.trim() || '';
  if (!jsonPayload) {
    return { plainAchievement, meta: {} };
  }

  try {
    const parsed = JSON.parse(jsonPayload) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { plainAchievement, meta: {} };
    }
    const meta: ResultStoryMeta = {};
    for (const key of META_KEYS) {
      if (typeof parsed[key] === 'string') {
        const trimmed = parsed[key].trim();
        if (trimmed.length > 0) {
          meta[key] = trimmed;
        }
      }
    }
    return { plainAchievement, meta };
  } catch {
    return { plainAchievement, meta: {} };
  }
}

export function encodeAchievementWithStoryMeta(
  plainAchievement: string,
  meta: Partial<ResultStoryMeta>,
): string {
  const { plainAchievement: cleanPlain } = decodeAchievementStoryMeta(plainAchievement);
  const cleanMeta = sanitizeMeta(meta);
  if (Object.keys(cleanMeta).length === 0) {
    return cleanPlain;
  }

  // Prevent any literal "-->" inside user copy from prematurely terminating the comment marker.
  const serialized = JSON.stringify(cleanMeta).replace(/-->/g, '--\\u003e');
  const block = `${META_PREFIX}${serialized}${META_SUFFIX}`;
  return cleanPlain ? `${cleanPlain}\n\n${block}` : block;
}

export function mergeResultStoryMeta(
  existing: ResultStoryMeta,
  patch: Partial<ResultStoryMeta>,
): ResultStoryMeta {
  const merged: ResultStoryMeta = { ...sanitizeMeta(existing) };
  for (const key of META_KEYS) {
    if (patch[key] !== undefined) {
      const trimmed = typeof patch[key] === 'string' ? patch[key].trim() : '';
      if (trimmed.length > 0) {
        merged[key] = trimmed;
      } else {
        delete merged[key];
      }
    }
  }
  return merged;
}
