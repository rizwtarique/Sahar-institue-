import { useState, type ReactNode } from 'react';
import {
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from '../ui/Primitives';
import { Breadcrumbs, Drawer, ThemeToggle } from '../ui/DawnUI';

export interface PortalNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
  group?: string;
  badge?: string | number;
}

interface PortalShellProps<T extends string> {
  portalLabel: string;
  userName: string;
  userSubtext?: string;
  navItems: Array<PortalNavItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  onSignOut: () => void;
  pageTitle: string;
  pageSubtitle?: string;
  breadcrumbs: Array<{ label: string; onClick?: () => void }>;
  headerActions?: ReactNode;
  children: ReactNode;
}

function getInitialCollapsed(): boolean {
  try {
    return window.localStorage.getItem('sahar_sidebar_collapsed') === '1';
  } catch {
    return false;
  }
}

export function PortalShell<T extends string>({
  portalLabel,
  userName,
  userSubtext,
  navItems,
  activeId,
  onSelect,
  onSignOut,
  pageTitle,
  pageSubtitle,
  breadcrumbs,
  headerActions,
  children,
}: PortalShellProps<T>) {
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('sahar_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  // Group nav items cleanly while preserving declaration order
  const groups: Array<{ name: string; items: Array<PortalNavItem<T>> }> = [];
  for (const item of navItems) {
    const groupName = item.group || '';
    const existing = groups.find((g) => g.name === groupName);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.push({ name: groupName, items: [item] });
    }
  }

  // Up to 3 quick items on mobile bottom bar + "More" drawer
  const mobileQuickItems = navItems.slice(0, 3);

  const handleSelectNav = (id: T) => {
    onSelect(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[var(--bg)] text-[var(--text)] flex flex-col lg:flex-row">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="p-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandMark className="h-8 w-8 rounded-lg shrink-0" />
              <div className="min-w-0">
                <p className="font-display text-xs font-extrabold text-[var(--text)] leading-none truncate">
                  {userName}
                </p>
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-text)] truncate mt-1">
                  {portalLabel}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--sun-500)] transition-colors shrink-0 cursor-pointer mx-auto lg:mx-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav
          aria-label={`${portalLabel} navigation`}
          className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4"
        >
          {groups.map((grp) => (
            <div key={grp.name || 'default'} className="space-y-1">
              {grp.name && !collapsed && (
                <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {grp.name}
                </p>
              )}
              {grp.items.map(({ id, label, icon: Icon, badge }) => {
                const active = activeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectNav(id)}
                    aria-current={active ? 'page' : undefined}
                    title={collapsed ? label : undefined}
                    className={`w-full inline-flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      collapsed ? 'justify-center' : 'justify-between'
                    } ${
                      active
                        ? 'bg-[var(--sun-500)]/15 text-[var(--accent-text)] font-semibold border border-[var(--sun-500)]/35'
                        : 'text-[var(--text-muted)] font-medium border border-transparent hover:text-[var(--text)] hover:bg-[var(--surface-raised)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </span>
                    {!collapsed && badge !== undefined && (
                      <span
                        className={`font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded ${
                          active
                            ? 'bg-[var(--sun-500)] text-[var(--ink-950)] font-bold'
                            : 'bg-[var(--surface-raised)] text-[var(--text-muted)]'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--border)] space-y-2">
          {!collapsed && userSubtext && (
            <p className="px-2 text-[11px] text-[var(--text-muted)] truncate">{userSubtext}</p>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title={collapsed ? 'Sign Out' : undefined}
            className={`w-full inline-flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm font-medium text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors cursor-pointer ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md px-4 sm:px-8 py-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={`Open ${portalLabel} menu`}
                className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] cursor-pointer shrink-0"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <Breadcrumbs items={breadcrumbs} />
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text)] tracking-tight truncate mt-0.5">
                  {pageTitle}
                </h1>
                {pageSubtitle && (
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {pageSubtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden sm:block">
                <ThemeToggle variant="segmented" />
              </div>
              <div className="sm:hidden">
                <ThemeToggle variant="pill" />
              </div>
              {headerActions}
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 px-4 sm:px-8 py-6 pb-24 lg:pb-10">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Quick Bar */}
      <nav
        aria-label={`${portalLabel} quick navigation`}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-2 py-1.5 grid grid-cols-4 gap-1"
      >
        {mobileQuickItems.map(({ id, label, icon: Icon }) => {
          const active = activeId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectNav(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--sun-500)] text-[var(--ink-950)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{label.split(' ')[0]}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      <Drawer
        open={mobileMenuOpen}
        title={portalLabel}
        onClose={() => setMobileMenuOpen(false)}
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <p className="font-display text-sm font-bold text-[var(--text)] truncate">{userName}</p>
            {userSubtext && (
              <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">{userSubtext}</p>
            )}
          </div>

          <div className="space-y-4">
            {groups.map((grp) => (
              <div key={grp.name || 'default'} className="space-y-1">
                {grp.name && (
                  <p className="px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    {grp.name}
                  </p>
                )}
                {grp.items.map(({ id, label, icon: Icon }) => {
                  const active = activeId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectNav(id)}
                      className={`w-full inline-flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sun-500)] text-[var(--ink-950)] font-semibold'
                          : 'text-[var(--text)] hover:bg-[var(--surface-raised)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[var(--border)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">Appearance</span>
              <ThemeToggle variant="segmented" />
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onSignOut();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--danger)]/35 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
