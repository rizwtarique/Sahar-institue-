export interface NavLinkItem {
  label: string;
  href: string;
}

export interface GooeyParticleSpec {
  id: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  time: number;
  scale: number;
  rotate: number;
  colorIndex: number;
}

export function getActiveNavIndex(currentPath: string, items: ReadonlyArray<NavLinkItem>): number {
  const cleanPath = (currentPath || '/').split('?')[0].split('#')[0] || '/';
  return items.findIndex((item) => {
    if (item.href === '/' || item.href === '/faculty') {
      return cleanPath === item.href;
    }
    return cleanPath === item.href || cleanPath.startsWith(`${item.href}/`);
  });
}

function createNoise(n = 1, rand: () => number): number {
  return n / 2 - rand() * n;
}

function getXY(
  distance: number,
  pointIndex: number,
  totalPoints: number,
  rand: () => number,
): [number, number] {
  const angle = ((360 + createNoise(8, rand)) / totalPoints) * pointIndex * (Math.PI / 180);
  return [distance * Math.cos(angle), distance * Math.sin(angle)];
}

export function generateGooeyParticles(options: {
  particleCount: number;
  particleDistances: [number, number];
  particleR: number;
  animationTime: number;
  timeVariance: number;
  colorCount: number;
  rng?: () => number;
}): GooeyParticleSpec[] {
  const {
    particleCount,
    particleDistances,
    particleR,
    animationTime,
    timeVariance,
    colorCount,
    rng = Math.random,
  } = options;

  if (particleCount <= 0 || colorCount <= 0) return [];

  const particles: GooeyParticleSpec[] = [];
  const d = particleDistances;

  for (let i = 0; i < particleCount; i++) {
    const t = animationTime * 2 + createNoise(timeVariance * 2, rng);
    const r = particleR;
    const rotateVal = createNoise(r / 10, rng);
    const start = getXY(d[0], particleCount - i, particleCount, rng);
    const end = getXY(d[1] + createNoise(7, rng), particleCount - i, particleCount, rng);

    particles.push({
      id: i,
      startX: Number(start[0].toFixed(2)),
      startY: Number(start[1].toFixed(2)),
      endX: Number(end[0].toFixed(2)),
      endY: Number(end[1].toFixed(2)),
      time: Math.max(240, Math.round(t)),
      scale: Number((1 + createNoise(0.2, rng)).toFixed(3)),
      rotate: Number(
        (rotateVal > 0 ? (rotateVal + r / 20) * 10 : (rotateVal - r / 20) * 10).toFixed(2),
      ),
      colorIndex: Math.floor(rng() * colorCount) % colorCount,
    });
  }

  return particles;
}
