export const HERO_SLIDE_INTERVAL_MS = 5000;

export function clampHeroIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  const normalized = Math.trunc(index) % total;
  return normalized < 0 ? normalized + total : normalized;
}

export function getNextHeroIndex(current: number, total: number): number {
  if (total <= 1) return 0;
  return clampHeroIndex(current + 1, total);
}

export function getPrevHeroIndex(current: number, total: number): number {
  if (total <= 1) return 0;
  return clampHeroIndex(current - 1, total);
}
