import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  generateGooeyParticles,
  type GooeyParticleSpec,
  type NavLinkItem,
} from '../../lib/gooeyNav';

interface GooeyNavProps {
  items: ReadonlyArray<NavLinkItem>;
  activeIndex: number;
  onNavigate: (href: string, index: number) => void;
  animationTime?: number;
  particleCount?: number;
  particleDistances?: [number, number];
  particleR?: number;
  timeVariance?: number;
  colors?: ReadonlyArray<string>;
  ariaLabel?: string;
  className?: string;
}

interface PillRect {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

interface RenderedParticle extends GooeyParticleSpec {
  batchKey: number;
  color: string;
}

const DEFAULT_PLUM_COLORS = [
  '#8E1F74',
  '#B74F8E',
  '#C76AA3',
  '#70165B',
];

export function GooeyNav({
  items,
  activeIndex,
  onNavigate,
  animationTime = 600,
  particleCount = 15,
  particleDistances = [44, 8],
  particleR = 85,
  timeVariance = 280,
  colors = DEFAULT_PLUM_COLORS,
  ariaLabel = 'Primary navigation',
  className = 'inline-flex',
}: GooeyNavProps) {
  const shouldReduceMotion = useReducedMotion();
  const rawId = useId();
  const filterId = `sahar-gooey-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const batchCounterRef = useRef(0);
  const cleanupTimersRef = useRef<number[]>([]);

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pillRect, setPillRect] = useState<PillRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
  });
  const [isMorphing, setIsMorphing] = useState(false);
  const [particles, setParticles] = useState<RenderedParticle[]>([]);

  // Active route index drives the solid plum gooey blob; if on Home (/), hover smoothly previews the blob
  const targetIndex = activeIndex >= 0 ? activeIndex : hoveredIndex ?? -1;

  const measureTargetPill = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl || targetIndex < 0 || targetIndex >= items.length) {
      setPillRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const anchorEl = linkRefs.current[targetIndex];
    if (!anchorEl) return;

    const nextLeft = anchorEl.offsetLeft;
    const nextTop = anchorEl.offsetTop;
    const nextWidth = anchorEl.offsetWidth;
    const nextHeight = anchorEl.offsetHeight;

    setPillRect((prev) => {
      if (
        prev.visible &&
        prev.left === nextLeft &&
        prev.top === nextTop &&
        prev.width === nextWidth &&
        prev.height === nextHeight
      ) {
        return prev;
      }
      return {
        left: nextLeft,
        top: nextTop,
        width: nextWidth,
        height: nextHeight,
        visible: true,
      };
    });
  }, [items.length, targetIndex]);

  useLayoutEffect(() => {
    measureTargetPill();
  }, [measureTargetPill]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    const onResize = () => measureTargetPill();
    window.addEventListener('resize', onResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      observer.observe(navEl);
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(onResize).catch(() => {});
    }

    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [measureTargetPill]);

  useEffect(() => {
    return () => {
      cleanupTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      cleanupTimersRef.current = [];
    };
  }, []);

  const spawnParticlesForIndex = useCallback(
    (index: number) => {
      if (shouldReduceMotion || particleCount <= 0) return;
      const anchorEl = linkRefs.current[index];
      if (!anchorEl) return;

      const batchKey = ++batchCounterRef.current;
      const specs = generateGooeyParticles({
        particleCount,
        particleDistances,
        particleR,
        animationTime,
        timeVariance,
        colorCount: colors.length,
      });

      const nextParticles: RenderedParticle[] = specs.map((spec) => ({
        ...spec,
        batchKey,
        color: colors[spec.colorIndex] ?? '#8E1F74',
      }));

      setParticles(nextParticles);
      setIsMorphing(true);

      const maxDuration = specs.reduce((max, p) => Math.max(max, p.time), animationTime) + 120;
      const morphTimer = window.setTimeout(() => setIsMorphing(false), Math.min(420, animationTime));
      const clearTimer = window.setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.batchKey !== batchKey));
      }, maxDuration);

      cleanupTimersRef.current.push(morphTimer, clearTimer);
    },
    [
      animationTime,
      colors,
      particleCount,
      particleDistances,
      particleR,
      shouldReduceMotion,
      timeVariance,
    ],
  );

  const handleActivate = (item: NavLinkItem, index: number, e?: MouseEvent<HTMLAnchorElement>) => {
    if (e) e.preventDefault();
    setHoveredIndex(null);
    spawnParticlesForIndex(index);
    onNavigate(item.href, index);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (index + 1) % items.length;
      linkRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (index - 1 + items.length) % items.length;
      linkRefs.current[prev]?.focus();
    }
  };

  const activeCenterX = pillRect.left + pillRect.width / 2;
  const activeCenterY = pillRect.top + pillRect.height / 2;

  return (
    <nav
      ref={navRef}
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredIndex(null)}
      className={`gooey-nav-root relative items-center gap-1 rounded-full p-1 ${className}`}
    >
      {/* True SVG alpha-threshold gooey filter — crisp over both light and dark headers */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
        width="0"
        height="0"
      >
        <defs>
          <filter id={filterId} x="-60%" y="-140%" width="220%" height="380%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* Gooey liquid blob + particle burst stage sitting strictly behind readable nav labels */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-visible"
        style={shouldReduceMotion ? undefined : { filter: `url(#${filterId})` }}
      >
        {pillRect.visible && (
          <span
            data-testid="gooey-nav-pill"
            className={`gooey-nav-pill ${isMorphing ? 'is-morphing' : ''} ${
              activeIndex < 0 ? 'is-preview' : ''
            }`}
            style={{
              width: `${pillRect.width}px`,
              height: `${pillRect.height}px`,
              transform: `translate3d(${pillRect.left}px, ${pillRect.top}px, 0)`,
            }}
          />
        )}

        {particles.length > 0 && pillRect.visible && (
          <div
            className="pointer-events-none absolute left-0 top-0"
            style={{
              transform: `translate3d(${activeCenterX}px, ${activeCenterY}px, 0)`,
            }}
          >
            {particles.map((particle) => {
              const pStyle = {
                '--start-x': `${particle.startX}px`,
                '--start-y': `${particle.startY}px`,
                '--end-x': `${particle.endX}px`,
                '--end-y': `${particle.endY}px`,
                '--time': `${particle.time}ms`,
                '--scale': `${particle.scale}`,
                '--rotate': `${particle.rotate}deg`,
                '--color': particle.color,
              } as CSSProperties;

              return (
                <span key={`${particle.batchKey}-${particle.id}`} className="gooey-particle" style={pStyle}>
                  <span className="gooey-point" />
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Crisp frosted-glass specular sheen synchronized above the SVG gooey filter */}
      {pillRect.visible && (
        <span
          aria-hidden="true"
          className={`gooey-nav-pill-sheen pointer-events-none z-[1] ${
            isMorphing ? 'is-morphing' : ''
          }`}
          style={{
            width: `${pillRect.width}px`,
            height: `${pillRect.height}px`,
            transform: `translate3d(${pillRect.left}px, ${pillRect.top}px, 0)`,
          }}
        />
      )}

      {/* Direct <a> children inside <nav> preserve clean DOM semantics & accessible labels */}
      {items.map((item, idx) => {
        const isCurrentRoute = idx === activeIndex;
        const isPillCovered = idx === targetIndex && pillRect.visible;

        return (
          <a
            key={item.href}
            ref={(el) => {
              linkRefs.current[idx] = el;
            }}
            href={item.href}
            aria-current={isCurrentRoute ? 'page' : undefined}
            data-active={isCurrentRoute ? 'true' : 'false'}
            onMouseEnter={() => {
              if (activeIndex < 0) setHoveredIndex(idx);
            }}
            onClick={(e) => handleActivate(item, idx, e)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 inline-flex items-center justify-center rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-700)] ${
              isPillCovered
                ? 'text-white font-semibold'
                : 'text-[var(--text)]/80 hover:text-[var(--text)] hover:bg-white/55 dark:hover:bg-white/10 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
            }`}
          >
            {item.label}
          </a>
        );
      })}
    </nav>
  );
}
