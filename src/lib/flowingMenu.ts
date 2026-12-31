export type FlowingMenuEdge = 'top' | 'bottom';

/**
 * React Bits FlowingMenu closest-edge detection.
 * Computes squared Euclidean distance from pointer coordinates to the horizontal
 * midpoint of the top vs. bottom edge to determine which side the marquee enters/exits.
 */
export function findClosestEdge(
  mouseX: number,
  mouseY: number,
  width: number,
  height: number,
): FlowingMenuEdge {
  if (height <= 0 || width <= 0) return 'bottom';
  const centerX = width / 2;
  const topEdgeDist = (mouseX - centerX) ** 2 + mouseY ** 2;
  const bottomEdgeDist = (mouseX - centerX) ** 2 + (mouseY - height) ** 2;
  return topEdgeDist < bottomEdgeDist ? 'top' : 'bottom';
}

/**
 * Builds the seamless marquee copy array for one half of the looping track.
 * The component renders two identical halves so CSS translateX(-50%) loops seamlessly.
 */
export function buildMarqueeRepeatItems(
  label: string,
  marqueeText?: string,
  repetitions = 4,
): string[] {
  const safeText = (marqueeText || label).trim();
  if (!safeText) return [];
  const count = Math.max(2, Math.min(12, Math.floor(repetitions)));
  return Array.from({ length: count }, () => safeText);
}

/**
 * Calculates a smooth, consistent marquee duration (seconds) from text length and speed.
 */
export function getMarqueeDurationSeconds(text: string, speed = 15): number {
  const baseSpeed = Math.max(6, Math.min(40, speed));
  const len = Math.max(8, text.trim().length);
  const scale = 1 + Math.min(0.65, (len - 8) / 48);
  return Number((baseSpeed * scale).toFixed(2));
}
