import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { useTheme, type ThemeMode } from '../../lib/theme';

/* ============================================================================
 * 1. DAWN MOTIFS (HorizonLine, DawnRays, ThemeToggle)
 * ========================================================================== */

export function HorizonDivider({
  className = '',
  showSun = true,
  label,
}: {
  className?: string;
  showSun?: boolean;
  label?: string;
}) {
  return (
    <div className={`relative flex items-center w-full ${className}`} role="separator" aria-label={label}>
      <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[var(--brand-500)]/70 to-[var(--brand-500)]" />
      {showSun && (
        <div className="px-3 flex items-center gap-2 shrink-0">
          <svg
            width="28"
            height="14"
            viewBox="0 0 28 14"
            fill="none"
            aria-hidden="true"
            className="text-[var(--brand-600)]"
          >
            <path d="M2 13a12 12 0 0 1 24 0H2Z" fill="currentColor" />
            <line x1="0" y1="13.5" x2="28" y2="13.5" stroke="currentColor" strokeWidth="1" />
          </svg>
          {label && (
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              {label}
            </span>
          )}
        </div>
      )}
      <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[var(--brand-500)]/70 to-[var(--brand-500)]" />
    </div>
  );
}

export function DawnBackground({
  className = '',
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full blur-3xl bg-[var(--sun-glow)] opacity-60"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function ThemeToggle({
  variant = 'pill',
  className = '',
}: {
  variant?: 'pill' | 'segmented';
  className?: string;
}) {
  const { mode, resolvedTheme, setMode, cycleTheme } = useTheme();

  if (variant === 'segmented') {
    const items: Array<{ id: ThemeMode; label: string; icon: ReactNode }> = [
      { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
      { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
      { id: 'system', label: 'Auto', icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" /> },
    ];
    return (
      <div
        role="group"
        aria-label="Theme mode"
        className={`inline-flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-0.5 ${className}`}
      >
        {items.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] ${
                active
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const label = mode === 'system' ? 'Auto' : mode === 'dark' ? 'Dark' : 'Light';
  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={`Theme: ${label} (click to switch)`}
      aria-label={`Theme is ${label}. Click to cycle Light, Dark, and System.`}
      className={`btn-press inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] hover:border-[var(--sun-500)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] ${className}`}
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        {mode === 'system' ? (
          <Monitor className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
        ) : resolvedTheme === 'dark' ? (
          <Moon className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
        ) : (
          <Sun className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
        )}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

/* ============================================================================
 * 2. BUTTONS & ACTIONS
 * ========================================================================== */

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--brand-700)] text-white hover:bg-[var(--brand-600)] active:bg-[#70165B] border border-[var(--brand-700)] font-semibold shadow-xs',
  secondary:
    'bg-[var(--surface-tint)] text-[var(--brand-700)] dark:text-[var(--text)] border border-[var(--border)] hover:border-[var(--brand-600)] font-semibold',
  outline:
    'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-raised)] font-semibold',
  ghost:
    'bg-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] font-medium',
  danger:
    'bg-[var(--danger)] text-white hover:opacity-90 font-semibold',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-lg',
  lg: 'px-6 py-3 text-sm rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`btn-press inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  variant = 'outline',
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`btn-press inline-flex items-center justify-center h-11 w-11 sm:h-9 sm:w-9 rounded-lg cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] ${BUTTON_VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ============================================================================
 * 3. FORM INPUTS
 * ========================================================================== */

const INPUT_BASE =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 transition-colors focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25 disabled:opacity-60';

export function Input({
  label,
  error,
  hint,
  className = '',
  id,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <div>
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-[var(--text)] mb-1.5">
          {label}
          {rest.required && <span className="text-[var(--danger)] ml-1">*</span>}
        </label>
      )}
      <input id={fieldId} className={`${INPUT_BASE} ${className}`} {...rest} />
      {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  className = '',
  id,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <div>
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-[var(--text)] mb-1.5">
          {label}
        </label>
      )}
      <textarea id={fieldId} className={`${INPUT_BASE} ${className}`} {...rest} />
      {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}

export function Select({
  label,
  error,
  className = '',
  id,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <div>
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-[var(--text)] mb-1.5">
          {label}
        </label>
      )}
      <select id={fieldId} className={`${INPUT_BASE} ${className}`} {...rest}>
        {children}
      </select>
      {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  disabled,
  className = '',
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={`inline-flex items-start gap-2.5 text-sm text-[var(--text)] cursor-pointer ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--sun-500)] cursor-pointer"
      />
      <span>{label}</span>
    </label>
  );
}

export function Radio({
  label,
  name,
  value,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-[var(--text)] cursor-pointer">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="h-4 w-4 border-[var(--border)] accent-[var(--sun-500)] cursor-pointer"
      />
      <span>{label}</span>
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sun-500)] rounded-full"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
          checked
            ? 'bg-[var(--sun-500)] border-[var(--sun-600)]'
            : 'bg-[var(--surface-raised)] border-[var(--border)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform ${
            checked ? 'translate-x-5.5 bg-[var(--ink-950)]' : 'translate-x-1 bg-[var(--text-muted)]'
          }`}
        />
      </span>
      {label && <span className="text-sm font-medium text-[var(--text)]">{label}</span>}
    </button>
  );
}

export function DatePicker(props: InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  return <Input type="date" {...props} />;
}

export function FileUpload({
  label,
  accept,
  onFileSelect,
  helperText,
  disabled,
}: {
  label: string;
  accept?: string;
  onFileSelect: (file: File) => void;
  helperText?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-raised)]/60 p-4 text-center">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFileSelect(f);
        }}
        className="hidden"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
      </Button>
      {helperText && <p className="mt-2 text-xs text-[var(--text-muted)]">{helperText}</p>}
    </div>
  );
}

/* ============================================================================
 * 4. LAYOUT, CARDS, TABLES, DATA & NAVIGATION
 * ========================================================================== */

export function Card({
  children,
  className = '',
  raised = false,
}: {
  children: ReactNode;
  className?: string;
  raised?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border border-[var(--border)] ${
        raised ? 'bg-[var(--surface-raised)]' : 'bg-[var(--surface)]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sublabel,
  tone = 'default',
  icon,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: 'default' | 'sun' | 'success' | 'danger' | 'warning';
  icon?: ReactNode;
}) {
  const valueClass =
    tone === 'success'
      ? 'text-[var(--success)]'
      : tone === 'danger'
        ? 'text-[var(--danger)]'
        : tone === 'warning'
          ? 'text-[var(--warning)]'
          : tone === 'sun'
            ? 'text-[var(--accent-text)] dark:text-[var(--sun-500)]'
            : 'text-[var(--text)]';

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
        {icon && <span className="text-[var(--text-muted)] shrink-0">{icon}</span>}
      </div>
      <p className={`mt-1.5 font-mono text-2xl font-extrabold tabular-nums tracking-tight ${valueClass}`}>
        {value}
      </p>
      {sublabel && <p className="mt-1 text-[11px] font-medium text-[var(--text-muted)]">{sublabel}</p>}
    </div>
  );
}

export function Table({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] ${className}`}>
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  );
}

export function DataList({
  items,
}: {
  items: Array<{ label: string; value: ReactNode }>;
}) {
  return (
    <dl className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
      {items.map((item) => (
        <div key={item.label} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
          <dt className="text-xs font-medium text-[var(--text-muted)]">{item.label}</dt>
          <dd className="font-medium text-[var(--text)] tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel = 'Tabs',
}: {
  items: Array<{ id: T; label: string; count?: number }>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)]"
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              active
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="ml-1.5 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                ({item.count})
              </span>
            )}
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--sun-500)]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  icon,
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'sun' | 'success' | 'warning' | 'danger';
  icon?: ReactNode;
  className?: string;
}) {
  const styles =
    tone === 'sun'
      ? 'bg-[var(--sun-500)] text-[var(--ink-950)] border-[var(--sun-600)]/40'
      : tone === 'success'
        ? 'bg-[var(--success)]/12 text-[var(--success)] border-[var(--success)]/30'
        : tone === 'warning'
          ? 'bg-[var(--warning)]/12 text-[var(--warning)] border-[var(--warning)]/30'
          : tone === 'danger'
            ? 'bg-[var(--danger)]/12 text-[var(--danger)] border-[var(--danger)]/30'
            : 'bg-[var(--surface-raised)] text-[var(--text)] border-[var(--border)]';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}

export function Avatar({
  src,
  name,
  size = 'md',
}: {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'SI';
  const dim = size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm';

  if (!src || failed) {
    return (
      <span
        className={`${dim} inline-flex items-center justify-center rounded-full bg-[var(--sun-500)] text-[var(--ink-950)] font-display font-bold shrink-0`}
        aria-label={name}
      >
        {initials}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} rounded-full object-cover border border-[var(--border)] shrink-0`}
    />
  );
}

/* ============================================================================
 * 5. OVERLAYS, FEEDBACK & UTILITY CONTROLS
 * ========================================================================== */

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidth} rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl overflow-hidden my-auto`}
      >
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4">
          <h3 className="font-display text-lg font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="btn-press h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full bg-[var(--surface)] text-[var(--text)] border-l border-[var(--border)] flex flex-col shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <h3 className="font-display text-base font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Dropdown({
  trigger,
  children,
  align = 'right',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      {trigger({ open, toggle: () => setOpen((p) => !p) })}
      {open && (
        <div
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } mt-2 min-w-[200px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-xl py-1.5 z-50`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block rounded-md bg-[#1F1A17] text-white px-2 py-1 text-[11px] font-medium whitespace-nowrap shadow-md z-40"
      >
        {text}
      </span>
    </span>
  );
}

export interface ToastMessage {
  id: string;
  title: string;
  tone?: 'info' | 'success' | 'danger';
}

export function ToastBanner({
  message,
  tone = 'success',
  onDismiss,
}: {
  message: string;
  tone?: 'info' | 'success' | 'danger';
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const Icon = tone === 'danger' ? AlertCircle : tone === 'info' ? Info : CheckCircle2;
  const toneClasses =
    tone === 'danger'
      ? 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]'
      : tone === 'info'
        ? 'border-[var(--sun-500)]/50 bg-[var(--surface-raised)] text-[var(--text)]'
        : 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success)]';

  return (
    <div
      role="status"
      className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${toneClasses}`}
    >
      <span className="inline-flex items-center gap-2">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-1 rounded hover:opacity-75 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; onClick?: () => void }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
      {items.map((item, idx) => (
        <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
          {idx > 0 && <span aria-hidden="true">/</span>}
          {item.onClick ? (
            <button
              type="button"
              onClick={item.onClick}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ) : (
            <span className="font-semibold text-[var(--text)]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        <span>Previous</span>
      </Button>
      <span className="text-xs sm:text-sm text-[var(--text-muted)] tabular-nums font-mono">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
      >
        <span>Next</span>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search
        className="pointer-events-none h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--sun-500)] focus:outline-none focus:ring-2 focus:ring-[var(--sun-500)]/25"
      />
    </div>
  );
}

export function FilterBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 flex flex-wrap items-center gap-3 ${className}`}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className = 'h-6 w-full' }: { className?: string }) {
  return <div className={`rounded-lg bg-[var(--surface-raised)] animate-pulse ${className}`} />;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
      {icon && (
        <div className="mx-auto mb-3 h-11 w-11 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-text)]">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-bold text-[var(--text)]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-muted)] leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger)]/8 px-4 py-3 text-sm text-[var(--danger)] flex flex-wrap items-center justify-between gap-3"
    >
      <span className="inline-flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </span>
      {onRetry && (
        <Button variant="primary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry</span>
        </Button>
      )}
    </div>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
      <div>
        {kicker && (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {kicker}
          </p>
        )}
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)] tracking-tight">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-[var(--text-muted)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export { Check };
