import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';
import {
  buildMarqueeRepeatItems,
  findClosestEdge,
  getMarqueeDurationSeconds,
  type FlowingMenuEdge,
} from '../../lib/flowingMenu';

export interface FlowingMenuItem {
  id: string;
  label: string;
  /** Optional href renders an accessible <a>; otherwise renders a <button>. */
  href?: string;
  /** Secondary short caption displayed on showcase/drawer rows and inside marquee ribbon. */
  meta?: string;
  /** Optional custom marquee phrase (defaults to label + meta). */
  marqueeText?: string;
  /** Optional leading editorial index (e.g. "01"). */
  index?: string;
  /** Optional Lucide icon rendered in sidebar/drawer/compact rows. */
  icon?: LucideIcon;
  /** Optional numeric/text counter rendered on the trailing edge (e.g. pending enquiries). */
  badge?: string | number;
  /** Whether this item represents the active route/tab. */
  active?: boolean;
  /** Optional click handler. */
  onClick?: () => void;
}

export type FlowingMenuVariant = 'showcase' | 'sidebar' | 'drawer' | 'compact';
export type FlowingMenuTone = 'adaptive' | 'dark';

export interface FlowingMenuProps {
  items: ReadonlyArray<FlowingMenuItem>;
  variant?: FlowingMenuVariant;
  tone?: FlowingMenuTone;
  collapsed?: boolean;
  ariaLabel?: string;
  asNav?: boolean;
  speed?: number;
  className?: string;
  showBorders?: boolean;
  onItemSelect?: (item: FlowingMenuItem) => void;
}

interface ItemInteractionState {
  isActive: boolean;
  edge: FlowingMenuEdge;
}

const DEFAULT_REPETITIONS: Record<FlowingMenuVariant, number> = {
  showcase: 5,
  drawer: 4,
  sidebar: 4,
  compact: 4,
};

function FlowingMenuRow({
  item,
  variant,
  tone,
  collapsed,
  speed,
  isFirst,
  isLast,
  showBorders,
  onRegisterRef,
  onKeyDown,
  onItemSelect,
}: {
  item: FlowingMenuItem;
  variant: FlowingMenuVariant;
  tone: FlowingMenuTone;
  collapsed: boolean;
  speed: number;
  isFirst: boolean;
  isLast: boolean;
  showBorders: boolean;
  onRegisterRef: (el: HTMLAnchorElement | HTMLButtonElement | null) => void;
  onKeyDown: (e: KeyboardEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
  onItemSelect?: (item: FlowingMenuItem) => void;
}) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [hoverState, setHoverState] = useState<ItemInteractionState>({
    isActive: false,
    edge: 'bottom',
  });

  const detectEdge = useCallback((clientX: number, clientY: number): FlowingMenuEdge => {
    const el = rowRef.current;
    if (!el) return 'bottom';
    const rect = el.getBoundingClientRect();
    return findClosestEdge(clientX - rect.left, clientY - rect.top, rect.width, rect.height);
  }, []);

  const handleMouseEnter = (e: MouseEvent<HTMLDivElement>) => {
    const edge = detectEdge(e.clientX, e.clientY);
    setHoverState({ isActive: true, edge });
  };

  const handleMouseLeave = (e: MouseEvent<HTMLDivElement>) => {
    const edge = detectEdge(e.clientX, e.clientY);
    setHoverState({ isActive: false, edge });
  };

  const handleFocus = (e: FocusEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    // Only show marquee reveal on keyboard focus to avoid sticking after mouse clicks
    if (e.currentTarget.matches(':focus-visible')) {
      setHoverState({ isActive: true, edge: 'bottom' });
    }
  };

  const handleBlur = () => {
    setHoverState((prev) => ({ ...prev, isActive: false }));
  };

  const handleClick = (e: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    if (item.href && (item.onClick || onItemSelect)) {
      e.preventDefault();
    }
    item.onClick?.();
    onItemSelect?.(item);
  };

  const marqueePhrase = useMemo(() => {
    if (item.marqueeText) return item.marqueeText;
    if (variant === 'showcase' && item.meta) return `${item.label} · ${item.meta}`;
    return item.label;
  }, [item.label, item.marqueeText, item.meta, variant]);

  const repeatItems = useMemo(
    () => buildMarqueeRepeatItems(item.label, marqueePhrase, DEFAULT_REPETITIONS[variant]),
    [item.label, marqueePhrase, variant],
  );

  const duration = useMemo(
    () => getMarqueeDurationSeconds(marqueePhrase, speed),
    [marqueePhrase, speed],
  );

  const Icon = item.icon;
  const isDark = tone === 'dark';

  const borderClasses = showBorders
    ? `${isFirst ? 'border-t' : ''} border-b ${
        isDark ? 'border-white/12' : 'border-[var(--border)]'
      }`
    : isLast
      ? ''
      : '';

  const rowHeightClass =
    variant === 'showcase'
      ? 'min-h-[72px] sm:min-h-[88px] lg:min-h-[104px]'
      : variant === 'drawer'
        ? 'min-h-[50px]'
        : variant === 'sidebar'
          ? collapsed
            ? 'h-10'
            : 'min-h-[40px]'
          : 'min-h-[44px]';

  const activeBgClass = item.active
    ? isDark
      ? 'bg-white/[0.08]'
      : 'bg-[var(--brand-700)]/[0.09] dark:bg-[var(--brand-600)]/[0.18]'
    : '';

  const restingTextClass = item.active
    ? isDark
      ? 'text-[#F5CBE4] font-semibold'
      : 'text-[var(--accent-text)] font-semibold'
    : isDark
      ? 'text-[#FCF5F9] font-medium'
      : 'text-[var(--text)] font-medium';

  const controlBaseClass =
    variant === 'showcase'
      ? 'w-full h-full px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4 text-left cursor-pointer'
      : variant === 'drawer'
        ? 'w-full h-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer'
        : variant === 'sidebar'
          ? collapsed
            ? 'w-full h-full flex items-center justify-center cursor-pointer'
            : 'w-full h-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer'
          : 'w-full h-full px-2 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer';

  const marqueeStyle = {
    '--fm-duration': `${duration}s`,
  } as CSSProperties;

  // Inner counter-translate gives the signature React Bits FlowingMenu curtain reveal
  const outerTransform = hoverState.isActive
    ? 'translate3d(0, 0%, 0)'
    : hoverState.edge === 'top'
      ? 'translate3d(0, -102%, 0)'
      : 'translate3d(0, 102%, 0)';

  const innerTransform = hoverState.isActive
    ? 'translate3d(0, 0%, 0)'
    : hoverState.edge === 'top'
      ? 'translate3d(0, 102%, 0)'
      : 'translate3d(0, -102%, 0)';

  const innerContent = (
    <>
      <span
        className={`inline-flex items-center min-w-0 ${
          variant === 'showcase'
            ? 'gap-4 sm:gap-6'
            : variant === 'sidebar' && collapsed
              ? 'justify-center'
              : 'gap-2.5'
        }`}
      >
        {variant === 'showcase' && item.index && (
          <span
            className={`font-mono text-xs tabular-nums shrink-0 ${
              isDark ? 'text-[#E69EC9]' : 'text-[var(--accent-text)]'
            }`}
          >
            {item.index}
          </span>
        )}

        {Icon && (
          <Icon
            className={`shrink-0 ${
              variant === 'showcase' ? 'h-5 w-5 sm:h-6 sm:w-6 opacity-80' : 'h-4 w-4'
            }`}
            aria-hidden="true"
          />
        )}

        {!(variant === 'sidebar' && collapsed) && (
          <span className="min-w-0 flex items-baseline gap-3">
            <span
              className={`truncate whitespace-nowrap ${
                variant === 'showcase'
                  ? 'font-editorial text-2xl sm:text-4xl lg:text-[2.75rem] leading-[1.08] tracking-[-0.02em]'
                  : variant === 'drawer'
                    ? 'font-display text-sm font-semibold'
                    : variant === 'sidebar'
                      ? 'text-[13px] leading-snug'
                      : 'text-sm leading-snug'
              }`}
            >
              {item.label}
            </span>
          </span>
        )}
      </span>

      {!(variant === 'sidebar' && collapsed) && (
        <span className="inline-flex items-center gap-3 shrink-0">
          {variant === 'showcase' && item.meta && (
            <span
              className={`hidden md:inline text-xs font-medium tracking-wide whitespace-nowrap ${
                isDark ? 'text-[#D8B9CC]' : 'text-[var(--text-muted)]'
              }`}
            >
              {item.meta}
            </span>
          )}

          {item.badge !== undefined && (
            <span
              className={`font-mono text-[11px] tabular-nums font-bold px-1.5 py-0.5 rounded ${
                item.active
                  ? 'bg-[var(--brand-700)] text-white'
                  : isDark
                    ? 'bg-white/15 text-white'
                    : 'bg-[var(--surface-tint)] text-[var(--accent-text)]'
              }`}
            >
              {item.badge}
            </span>
          )}

          {item.active && (variant === 'sidebar' || variant === 'drawer') && item.badge === undefined && (
            <span
              aria-hidden="true"
              className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${
                isDark ? 'text-[#E69EC9]' : 'text-[var(--accent-text)]'
              }`}
            >
              Active
            </span>
          )}

          {(variant === 'showcase' || variant === 'compact') && (
            <ArrowUpRight
              className={`shrink-0 ${
                variant === 'showcase' ? 'h-5 w-5 sm:h-6 sm:w-6 opacity-70' : 'h-3.5 w-3.5 opacity-60'
              }`}
              aria-hidden="true"
            />
          )}
        </span>
      )}
    </>
  );

  const marqueeRibbonContent =
    variant === 'sidebar' && collapsed ? (
      <div className="h-full w-full flex items-center justify-center text-white">
        {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
      </div>
    ) : (
      <div className="flowing-menu-track" style={marqueeStyle}>
        {[0, 1].map((halfIdx) => (
          <div
            key={halfIdx}
            className="flex items-center shrink-0 pr-6"
            aria-hidden="true"
          >
            {repeatItems.map((text, rIdx) => (
              <span
                key={`${halfIdx}-${rIdx}`}
                className={`inline-flex items-center whitespace-nowrap ${
                  variant === 'showcase'
                    ? 'gap-6 pr-6 font-editorial italic text-2xl sm:text-4xl lg:text-[2.65rem] font-medium tracking-[-0.015em]'
                    : variant === 'drawer'
                      ? 'gap-4 pr-4 font-display text-sm font-bold tracking-wide'
                      : variant === 'sidebar'
                        ? 'gap-3 pr-3 font-display text-[13px] font-bold tracking-wide'
                        : 'gap-3.5 pr-3.5 font-display text-sm font-bold tracking-wide'
                }`}
              >
                {Icon && rIdx % 2 === 0 && (
                  <Icon
                    className={variant === 'showcase' ? 'h-5 w-5 sm:h-6 sm:w-6 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                    aria-hidden="true"
                  />
                )}
                <span>{text}</span>
                {item.badge !== undefined && rIdx === 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-90">
                    ({item.badge})
                  </span>
                )}
                <span className="opacity-55 text-[0.65em]" aria-hidden="true">
                  ✦
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    );

  return (
    <div
      ref={rowRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-flowing-item={item.id}
      data-active={item.active ? 'true' : 'false'}
      data-hovered={hoverState.isActive ? 'true' : 'false'}
      data-edge={hoverState.edge}
      className={`flowing-menu-item relative overflow-hidden transition-colors duration-200 ${rowHeightClass} ${borderClasses} ${activeBgClass} ${
        variant === 'sidebar' && !showBorders ? 'rounded-lg' : ''
      }`}
    >
      {/* Interactive resting link / button */}
      {item.href ? (
        <a
          ref={(el) => onRegisterRef(el)}
          href={item.href}
          aria-current={item.active ? 'page' : undefined}
          title={variant === 'sidebar' && collapsed ? item.label : undefined}
          onClick={handleClick}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={onKeyDown}
          className={`relative z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-700)] ${controlBaseClass} ${restingTextClass} ${
            hoverState.isActive ? 'opacity-0' : 'opacity-100'
          } transition-opacity duration-150`}
        >
          {innerContent}
        </a>
      ) : (
        <button
          ref={(el) => onRegisterRef(el)}
          type="button"
          aria-current={item.active ? 'page' : undefined}
          title={variant === 'sidebar' && collapsed ? item.label : undefined}
          onClick={handleClick}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={onKeyDown}
          className={`relative z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-700)] ${controlBaseClass} ${restingTextClass} ${
            hoverState.isActive ? 'opacity-0' : 'opacity-100'
          } transition-opacity duration-150`}
        >
          {innerContent}
        </button>
      )}

      {/* Flowing marquee ribbon layer (slides smoothly from closest edge: top or bottom) */}
      <div
        aria-hidden="true"
        className={`flowing-menu-marquee pointer-events-none ${
          isDark ? 'is-dark-tone' : ''
        }`}
        style={{ transform: outerTransform }}
      >
        <div
          className="flowing-menu-marquee-inner"
          style={{ transform: innerTransform }}
        >
          {marqueeRibbonContent}
        </div>
      </div>
    </div>
  );
}

export function FlowingMenu({
  items,
  variant = 'showcase',
  tone = 'adaptive',
  collapsed = false,
  ariaLabel,
  asNav = false,
  speed = 16,
  className = '',
  showBorders = true,
  onItemSelect,
}: FlowingMenuProps) {
  const controlRefs = useRef<Array<HTMLAnchorElement | HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: KeyboardEvent<HTMLAnchorElement | HTMLButtonElement>, idx: number) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      controlRefs.current[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      controlRefs.current[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      controlRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      controlRefs.current[items.length - 1]?.focus();
    }
  };

  const containerClassName = `flowing-menu-root w-full flex flex-col ${
    variant === 'sidebar' && !showBorders ? 'gap-0.5' : ''
  } ${className}`;

  const rows = items.map((item, idx) => (
    <FlowingMenuRow
      key={item.id}
      item={item}
      variant={variant}
      tone={tone}
      collapsed={collapsed}
      speed={speed}
      isFirst={idx === 0}
      isLast={idx === items.length - 1}
      showBorders={showBorders}
      onRegisterRef={(el) => {
        controlRefs.current[idx] = el;
      }}
      onKeyDown={(e) => handleKeyDown(e, idx)}
      onItemSelect={onItemSelect}
    />
  ));

  if (asNav) {
    return (
      <nav aria-label={ariaLabel} className={containerClassName}>
        {rows}
      </nav>
    );
  }

  return (
    <div
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel}
      className={containerClassName}
    >
      {rows}
    </div>
  );
}
