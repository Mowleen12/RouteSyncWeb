import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { UserRole } from '../types/routesync';

interface AppShellProps {
  title: string;
  parentBreadcrumb?: { label: string; to: string };
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: 'dashboard' },
  { to: '/live-fleet', label: 'Live Fleet', icon: 'my_location' },
  { to: '/vehicles', label: 'Vehicles', icon: 'directions_bus' },
  { to: '/drivers', label: 'Drivers', icon: 'badge' },
  { to: '/routes', label: 'Routes & Stops', icon: 'route' },
  { to: '/passengers', label: 'Passengers', icon: 'group' },
  { to: '/schedules', label: 'Schedules', icon: 'calendar_month' },
  { to: '/trips', label: 'Trips', icon: 'commute' },
  { to: '/attendance', label: 'Attendance', icon: 'fact_check' },
  { to: '/notifications', label: 'Notifications', icon: 'notifications' },
  { to: '/complaints', label: 'Complaints', icon: 'report_problem', hasBadge: true },
  { to: '/reports', label: 'Reports', icon: 'bar_chart' },
  { to: '/settings', label: 'Institution Settings', icon: 'settings' },
];

function formatRoleLabel(role?: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'institution_admin':
      return 'Institution Admin';
    case 'transport_admin':
      return 'Transport Admin';
    case 'operations_staff':
      return 'Operations Staff';
    case 'driver':
      return 'Driver';
    case 'passenger':
      return 'Passenger';
    default:
      return 'Transport Admin';
  }
}

export function AppShell({ title, parentBreadcrumb, headerActions, children }: AppShellProps) {
  const {
    route,
    navigate,
    currentUser,
    workspace,
    institutionId,
    setInstitutionId,
    campusFilter,
    setCampusFilter,
    globalSearch,
    setGlobalSearch,
    logout,
    toasts,
    dismissToast,
    apiFetch,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [institutions, setInstitutions] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    if (currentUser?.role !== 'super_admin') {
      setInstitutions([]);
      return;
    }
    let cancelled = false;
    apiFetch<{ institutions: Array<{ id: string; name: string }> }>('/api/institutions')
      .then((data) => {
        if (!cancelled) setInstitutions(data.institutions || []);
      })
      .catch(() => {
        if (!cancelled) setInstitutions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.role, apiFetch]);

  const openComplaintsCount = workspace?.analytics.openComplaintsCount ?? 3;
  const unreadNotifsCount = workspace?.notifications.length ?? 3;
  const institutionName = workspace?.institution.name || 'Sharda University';
  const displayName = currentUser?.name || 'Vikram Mehta';
  const displayRole = formatRoleLabel(currentUser?.role);
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isNavActive = (itemTo: string) => {
    if (route === itemTo) return true;
    if (itemTo !== '/overview' && route.startsWith(`${itemTo}/`)) return true;
    return false;
  };

  const handleGlobalSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && globalSearch.trim().length > 0 && route === '/overview') {
      navigate('/live-fleet');
    }
  };

  const renderNavLinks = (isMobile = false) =>
    NAV_ITEMS.map((item) => {
      const active = isNavActive(item.to);
      return (
        <button
          key={item.to}
          type="button"
          onClick={() => {
            navigate(item.to);
            if (isMobile) setMobileOpen(false);
          }}
          aria-current={active ? 'page' : undefined}
          title={collapsed && !isMobile ? item.label : undefined}
          className={`w-full text-left flex items-center justify-between gap-3 px-3 py-2.5 rounded-md font-label text-label-md transition-colors duration-state-change cursor-pointer ${
            active
              ? 'bg-electric-lime text-on-electric-lime'
              : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-on-graphite'
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="material-symbols-outlined text-xl shrink-0" aria-hidden="true">
              {item.icon}
            </span>
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </span>
          {item.hasBadge && openComplaintsCount > 0 && (!collapsed || isMobile) && (
            <span className="px-1.5 py-0.5 rounded-full bg-coral text-on-coral font-label text-label-sm tabular-nums shrink-0">
              {openComplaintsCount}
            </span>
          )}
        </button>
      );
    });

  return (
    <div className="min-h-screen flex bg-warm-ivory text-graphite font-body antialiased">
      {/* Persistent Desktop Graphite Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 bg-graphite text-on-graphite min-h-screen flex-col justify-between border-r border-sidebar-hover transition-all duration-panel-enter ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div>
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-sidebar-hover">
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-md bg-electric-lime flex items-center justify-center text-on-electric-lime shrink-0">
                <span className="material-symbols-outlined text-xl" aria-hidden="true">
                  alt_route
                </span>
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <span className="font-headline text-title-md text-on-graphite block leading-tight truncate">
                    RouteSync
                  </span>
                  <span className="font-label text-label-sm text-sidebar-muted block truncate">
                    {institutionName}
                  </span>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label="Toggle sidebar"
              className="p-1.5 rounded-sm text-sidebar-muted hover:text-on-graphite hover:bg-sidebar-hover cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                dock_to_left
              </span>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Main navigation" className="p-3 flex flex-col gap-1">
            {renderNavLinks(false)}
          </nav>
        </div>

        {/* User Profile & Sign Out */}
        <div className="p-3 border-t border-sidebar-hover">
          <div className="flex items-center justify-between gap-2 p-2 rounded-md hover:bg-sidebar-hover transition-colors duration-state-change">
            <div className="flex items-center gap-3 min-w-0">
              {!avatarError ? (
                <img
                  src="/src/assets/images/avatar_vikram_mehta_1796543573713.jpg"
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-9 h-9 rounded-full object-cover shrink-0 border border-sidebar-muted/30"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-electric-lime text-on-electric-lime flex items-center justify-center font-headline text-label-md shrink-0">
                  {initials}
                </div>
              )}
              {!collapsed && (
                <div className="min-w-0">
                  <span className="font-label text-label-md text-on-graphite block truncate">
                    {displayName}
                  </span>
                  <span className="font-label text-label-sm text-sidebar-muted block truncate">
                    {displayRole}
                  </span>
                </div>
              )}
            </div>
            {!collapsed && (
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="p-1.5 rounded-sm text-sidebar-muted hover:text-on-graphite hover:bg-graphite cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  logout
                </span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-graphite/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-graphite text-on-graphite min-h-screen flex flex-col justify-between border-r border-sidebar-hover">
            <div className="overflow-y-auto">
              <div className="h-16 px-4 flex items-center justify-between border-b border-sidebar-hover">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-electric-lime flex items-center justify-center text-on-electric-lime">
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">
                      alt_route
                    </span>
                  </div>
                  <div>
                    <span className="font-headline text-title-md text-on-graphite block leading-tight">
                      RouteSync
                    </span>
                    <span className="font-label text-label-sm text-sidebar-muted block">
                      {institutionName}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-sm text-sidebar-muted hover:text-on-graphite"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              <nav aria-label="Mobile navigation" className="p-3 flex flex-col gap-1">
                {renderNavLinks(true)}
              </nav>
            </div>
            <div className="p-3 border-t border-sidebar-hover flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-electric-lime text-on-electric-lime flex items-center justify-center font-headline text-label-md shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <span className="font-label text-label-md text-on-graphite block truncate">
                    {displayName}
                  </span>
                  <span className="font-label text-label-sm text-sidebar-muted block truncate">
                    {displayRole}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                className="p-2 rounded-sm text-sidebar-muted hover:text-on-graphite"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  logout
                </span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-pure-white border-b border-border-grey px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-md border border-border-grey bg-pure-white flex items-center justify-center text-graphite cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                menu
              </span>
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sage-text min-w-0">
              <button
                type="button"
                onClick={() => navigate('/overview')}
                className="font-label text-label-md hover:text-graphite cursor-pointer truncate"
              >
                {institutionName}
              </button>
              {parentBreadcrumb && (
                <>
                  <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                    chevron_right
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(parentBreadcrumb.to)}
                    className="font-label text-label-md hover:text-graphite cursor-pointer truncate"
                  >
                    {parentBreadcrumb.label}
                  </button>
                </>
              )}
              <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                chevron_right
              </span>
              <span className="font-label text-label-md text-graphite truncate">{title}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {headerActions}

            {/* Institution Switcher (super_admin only) */}
            {currentUser?.role === 'super_admin' && institutions.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-md border border-border-grey bg-pure-white">
                <span className="material-symbols-outlined text-base text-graphite" aria-hidden="true">
                  domain
                </span>
                <select
                  aria-label="Select institution"
                  value={institutionId || ''}
                  onChange={(e) => {
                    if (e.target.value) setInstitutionId(e.target.value);
                  }}
                  className="bg-transparent border-0 p-0 pr-5 font-label text-label-md text-graphite focus:ring-0 focus:outline-none cursor-pointer max-w-[14rem]"
                >
                  {!institutionId && <option value="">Select institution</option>}
                  {institutions.map((institution) => (
                    <option key={institution.id} value={institution.id}>
                      {institution.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Campus Switcher */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-md border border-border-grey bg-warm-ivory">
              <span className="material-symbols-outlined text-base text-graphite" aria-hidden="true">
                apartment
              </span>
              <select
                aria-label="Select campus"
                value={campusFilter}
                onChange={(e) => setCampusFilter(e.target.value)}
                className="bg-transparent border-0 p-0 pr-5 font-label text-label-md text-graphite focus:ring-0 focus:outline-none cursor-pointer"
              >
                <option value="all">
                  All Campuses ({workspace?.campuses.length || 3})
                </option>
                {(workspace?.campuses || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Global Search */}
            <div className="relative hidden lg:block w-60">
              <span
                className="material-symbols-outlined text-sage-text text-lg absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={handleGlobalSearchKeyDown}
                placeholder="Search fleet, routes, drivers..."
                className="w-full pl-9 pr-3 py-1.5 rounded-md border border-border-grey bg-warm-ivory/60 font-body text-body-sm text-graphite placeholder:text-sage-text focus:border-graphite focus:outline-none"
              />
            </div>

            {/* Notification & Help */}
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label={`Notifications (${unreadNotifsCount})`}
              className="relative w-9 h-9 rounded-md border border-border-grey bg-pure-white flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                notifications
              </span>
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-coral text-on-coral font-label text-label-sm flex items-center justify-center tabular-nums">
                {Math.min(9, unreadNotifsCount)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/system-states')}
              aria-label="System states and documentation"
              title="System States & Diagnostics"
              className="w-9 h-9 rounded-md border border-border-grey bg-pure-white flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                help_outline
              </span>
            </button>
          </div>
        </header>

        {/* Workspace Canvas */}
        <main className="p-6 lg:p-8 flex-1 flex flex-col gap-6">{children}</main>
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
        >
          {toasts.map((t) => {
            const toneClass =
              t.tone === 'error'
                ? 'bg-coral-surface border-coral text-coral-text'
                : t.tone === 'warning'
                ? 'bg-warning-surface border-border-grey text-warning-text'
                : 'bg-graphite border-graphite text-on-graphite';
            const iconName =
              t.tone === 'error' ? 'error' : t.tone === 'warning' ? 'warning' : 'check_circle';
            const iconClass =
              t.tone === 'success'
                ? 'text-electric-lime'
                : t.tone === 'error'
                ? 'text-coral-text'
                : 'text-warning-text';
            return (
              <div
                key={t.id}
                className={`pointer-events-auto rounded-md border px-4 py-3 flex items-center justify-between gap-3 ${toneClass}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`material-symbols-outlined text-lg shrink-0 ${iconClass}`} aria-hidden="true">
                    {iconName}
                  </span>
                  <span className="font-body text-body-sm truncate">{t.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
