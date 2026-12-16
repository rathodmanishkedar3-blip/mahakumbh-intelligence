'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  Bus,
  ChevronRight,
  Clock,
  Compass,
  Database,
  Flame,
  Gauge,
  HeartPulse,
  Layers,
  LayoutDashboard,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  Radio,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { useCommand } from '@/context/CommandContext';
import { apiFetch } from '@/services/api';
import { SeverityBadge } from '@/components/ui/Badges';

interface NavGroup {
  group: string;
  items: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Command & GIS',
    items: [
      { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { href: '/live-map', label: 'Live GIS Map', icon: MapIcon },
      { href: '/live-location', label: 'Live Location', icon: LocateFixed },
      { href: '/search', label: 'Global Search', icon: Search },
      { href: '/presentation', label: 'Executive Deck', icon: Presentation },
    ],
  },
  {
    group: 'Infrastructure',
    items: [
      { href: '/facilities', label: 'Facility Directory (16)', icon: Building2 },
      { href: '/transport', label: 'CITILINC Transport', icon: Bus },
      { href: '/medical', label: 'Hospitals & Medical', icon: HeartPulse },
      { href: '/accommodation', label: 'Accommodation', icon: BedDouble },
      { href: '/restaurants', label: 'Restaurants', icon: Utensils },
      { href: '/security', label: 'Police & Security', icon: Shield },
    ],
  },
  {
    group: 'Crowd & Emergency',
    items: [
      { href: '/population', label: 'Population', icon: Users },
      { href: '/density', label: 'Crowd Density', icon: Gauge },
      { href: '/movement', label: 'Crowd Movement', icon: Compass },
      { href: '/incidents', label: 'Emergency Ops', icon: Flame },
      { href: '/alerts', label: 'Live Alerts', icon: AlertTriangle },
    ],
  },
  {
    group: 'Administration',
    items: [
      { href: '/facility-admin', label: 'Facility Admin', icon: Database },
      { href: '/zones', label: 'Zone Management', icon: Layers },
      { href: '/locations', label: 'Core Landmarks', icon: MapPin },
      { href: '/analytics', label: 'Analytics & Docs', icon: BarChart3 },
      { href: '/users', label: 'Users & RBAC', icon: ShieldCheck },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));

export function CommandShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    authLoading,
    login,
    wsStatus,
    lastTelemetryAt,
    notifications,
    refreshNotifications,
    toasts,
    dismissToast,
    themeMode,
    resolvedTheme,
    setThemeMode,
  } = useCommand();

  const ROLE_SWITCH_OPTIONS = [
    { username: 'superadmin', pass: 'KumbhAdmin@2027', label: 'Super Administrator' },
    { username: 'infra_admin', pass: 'Infra@2027', label: 'Infrastructure Admin' },
    { username: 'transport_admin', pass: 'Transit@2027', label: 'Transport Admin' },
    { username: 'medical_admin', pass: 'Medical@2027', label: 'Medical Admin' },
    { username: 'accom_admin', pass: 'Stay@2027', label: 'Accommodation Admin' },
    { username: 'security_admin', pass: 'Security@2027', label: 'Security Admin' },
    { username: 'observer_desk', pass: 'Observe@2027', label: 'Read-only Observer' },
  ];

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState('simhastha-2027-nashik');
  const [clock, setClock] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock(
        now.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (pathname === '/login') {
      router.replace('/dashboard');
    }
  }, [pathname, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        router.push('/search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  const currentNav = useMemo(() => {
    return (
      FLAT_NAV.find((i) => pathname === i.href || (i.href === '/dashboard' && pathname === '/')) || {
        group: 'Command',
        label: 'Overview',
        href: '/dashboard',
      }
    );
  }, [pathname]);

  const globalMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const routes = FLAT_NAV.filter(
      (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q),
    ).map((i) => ({ label: i.label, meta: i.group, href: i.href }));

    const quickFacilities = [
      { label: 'Bus Stops Directory', meta: 'Facility Filter', href: '/locations?category=bus_stop' },
      { label: 'Hospitals & Medical', meta: 'Facility Filter', href: '/locations?category=hospital' },
      { label: 'Guesthouses Directory', meta: 'Facility Filter', href: '/locations?category=guesthouse' },
      { label: 'Restaurants & Dining', meta: 'Facility Filter', href: '/locations?category=restaurant' },
      { label: 'Hotels Directory', meta: 'Facility Filter', href: '/locations?category=hotel' },
      { label: 'Police Stations', meta: 'Facility Filter', href: '/locations?category=police_station' },
    ].filter((f) => f.label.toLowerCase().includes(q));

    return [...routes, ...quickFacilities].slice(0, 7);
  }, [globalQuery]);

  if (pathname === '/login' || authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mono-black text-mono-text">
        <div className="enterprise-card flex items-center gap-3 rounded-md px-5 py-3">
          <Radio className="h-4 w-4 text-mono-grey" />
          <span className="font-mono text-xs uppercase tracking-widest text-mono-grey">
            Loading Command Center...
          </span>
        </div>
      </div>
    );
  }

  const handleQuickAck = async (alertId: string) => {
    try {
      await apiFetch(`/alerts/${alertId}/acknowledge`, { method: 'POST' });
      await refreshNotifications();
    } catch {
      // permission scoped
    }
  };

  return (
    <div className="flex min-h-screen bg-mono-black text-mono-text">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Enterprise Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-mono-border bg-mono-secondary transition-all duration-200 lg:static ${
          collapsed ? 'w-16' : 'w-60'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Row */}
        <div className="flex h-14 items-center justify-between border-b border-mono-border px-3">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-11 shrink-0 items-center justify-center overflow-hidden rounded border border-mono-border bg-white p-0.5">
              <img
                src="/kumbh360-logo.jpg"
                alt="Kumbh 360 Logo"
                className="h-full w-full object-contain"
              />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight text-mono-white">
                  Kumbh 360
                </div>
                <div className="font-mono text-[9px] tracking-widest text-mono-muted">
                  NASHIK • 2027
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden rounded p-1 text-mono-grey hover:bg-mono-elevated hover:text-mono-white lg:inline-flex"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-mono-grey hover:bg-mono-elevated lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group}>
              {!collapsed && (
                <div className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-wider text-mono-muted">
                  {grp.group}
                </div>
              )}
              <div className="space-y-0.5">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href || (item.href === '/dashboard' && pathname === '/');
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setSidebarOpen(false)}
                      className={`group flex items-center gap-2.5 rounded px-2.5 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'border border-mono-border bg-mono-elevated text-mono-white'
                          : 'border border-transparent text-mono-grey hover:bg-mono-card hover:text-mono-text'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-mono-white' : 'text-mono-muted group-hover:text-mono-text'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        {!collapsed && (
          <div className="border-t border-mono-border p-3">
            <div className="rounded border border-mono-border bg-mono-card px-2.5 py-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                  DEMO MODE
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              </div>
              <div className="mt-0.5 text-[11px] text-mono-muted">
                Simulated Telemetry • Aggregate Only
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Enterprise Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-mono-border bg-mono-secondary/95 px-4 backdrop-blur-sm">
          {/* Left: Mobile Trigger + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded border border-mono-border bg-mono-card p-1.5 text-mono-text hover:bg-mono-elevated lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="hidden sm:flex items-center gap-1.5 text-xs text-mono-muted">
              <span className="font-medium text-mono-grey">Kumbh 360</span>
              <ChevronRight className="h-3.5 w-3.5 text-mono-muted" />
              <span>{currentNav.group}</span>
              <ChevronRight className="h-3.5 w-3.5 text-mono-muted" />
              <span className="font-medium text-mono-white">{currentNav.label}</span>
            </div>
          </div>

          {/* Center: Global Search + Event Selector */}
          <div className="flex items-center gap-2">
            <div className="relative hidden md:block w-44 lg:w-48 xl:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-mono-muted" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Jump to module or facility..."
                className="h-8 w-full rounded border border-mono-border bg-mono-black pl-8 pr-3 text-xs text-mono-text placeholder-mono-muted outline-none transition focus:border-mono-grey"
              />
              {globalMatches.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 rounded-md border border-mono-border bg-mono-secondary shadow-2xl z-50">
                  {globalMatches.map((m) => (
                    <button
                      key={m.href}
                      type="button"
                      onClick={() => {
                        router.push(m.href);
                        setGlobalQuery('');
                      }}
                      className="flex w-full items-center justify-between border-b border-mono-border/50 px-3 py-2 text-left text-xs hover:bg-mono-elevated last:border-b-0"
                    >
                      <span className="text-mono-white">{m.label}</span>
                      <span className="font-mono text-[10px] text-mono-muted">{m.meta}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <select
              value={selectedEvent}
              onChange={(e) => setSelectedEvent(e.target.value)}
              aria-label="Select operational event"
              className="hidden xl:block h-8 rounded border border-mono-border bg-mono-black px-2.5 font-mono text-[11px] text-mono-text outline-none focus:border-mono-grey"
            >
              <option value="simhastha-2027-nashik">Simhastha 2027 • Nashik–Trimbak</option>
              <option value="shahi-snan-drill">Shahi Snan Command Drill (Sim)</option>
            </select>
          </div>

          {/* Right: Theme Mode, System Status, Clock, Notifications, Profile */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Auto / White / Obsidian Theme Switcher */}
            <div
              className="flex shrink-0 items-center overflow-hidden rounded border border-mono-border bg-mono-black"
              title={`Theme: ${themeMode.toUpperCase()} (${resolvedTheme === 'white' ? 'Morning White' : 'Night Obsidian'})`}
            >
              <button
                type="button"
                onClick={() => setThemeMode('auto')}
                title="Auto: White in morning (06:00–19:00), Obsidian at night"
                className={`flex h-7 shrink-0 items-center gap-1 px-2 font-mono text-[10px] uppercase transition ${
                  themeMode === 'auto'
                    ? 'bg-mono-white font-semibold text-mono-black'
                    : 'text-mono-grey hover:text-mono-white'
                }`}
              >
                <Clock className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">Auto</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('white')}
                title="White Theme (Daylight)"
                className={`flex h-7 shrink-0 items-center gap-1 px-2 font-mono text-[10px] uppercase transition ${
                  themeMode === 'white'
                    ? 'bg-mono-white font-semibold text-mono-black'
                    : 'text-mono-grey hover:text-mono-white'
                }`}
              >
                <Sun className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">White</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('obsidian')}
                title="Obsidian Theme (Night)"
                className={`flex h-7 shrink-0 items-center gap-1 px-2 font-mono text-[10px] uppercase transition ${
                  themeMode === 'obsidian'
                    ? 'bg-mono-white font-semibold text-mono-black'
                    : 'text-mono-grey hover:text-mono-white'
                }`}
              >
                <Moon className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">Obsidian</span>
              </button>
            </div>

            <div
              className="hidden lg:flex items-center gap-2 rounded border border-mono-border bg-mono-black px-2.5 py-1"
              title={
                lastTelemetryAt
                  ? `Last telemetry tick: ${new Date(lastTelemetryAt).toLocaleTimeString()}`
                  : 'Telemetry stream'
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  wsStatus === 'connected'
                    ? 'bg-emerald-500'
                    : wsStatus === 'reconnecting'
                    ? 'bg-amber-400'
                    : 'bg-red-500'
                }`}
              />
              <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                {wsStatus === 'connected' ? 'LIVE • DEMO' : wsStatus}
              </span>
            </div>

            <div className="hidden 2xl:block font-mono text-[11px] text-mono-grey tabular-nums">
              {clock} IST
            </div>

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative flex h-8 w-8 items-center justify-center rounded border border-mono-border bg-mono-card text-mono-text hover:bg-mono-elevated"
                aria-label="Notification center"
              >
                <Bell className="h-3.5 w-3.5" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[9px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-md border border-mono-border bg-mono-secondary shadow-2xl z-50">
                  <div className="flex items-center justify-between border-b border-mono-border px-3.5 py-2.5">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-mono-white">
                      Active Alerts ({notifications.length})
                    </span>
                    <Link
                      href="/alerts"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-mono-grey hover:text-mono-white"
                    >
                      View Console →
                    </Link>
                  </div>
                  <div className="max-h-80 divide-y divide-mono-border/70 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-mono-muted">
                        All simulated alerts acknowledged.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3 hover:bg-mono-card">
                          <div className="flex items-center justify-between gap-2">
                            <SeverityBadge severity={n.severity} />
                            <span className="font-mono text-[10px] text-mono-muted">
                              {new Date(n.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-medium text-mono-white">{n.title}</p>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-mono-grey">
                            <span className="truncate">{n.locationName}</span>
                            {n.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleQuickAck(n.id)}
                                className="ml-2 shrink-0 rounded border border-mono-border bg-mono-elevated px-2 py-0.5 font-mono text-[10px] text-mono-white hover:bg-mono-white hover:text-mono-black"
                              >
                                Ack
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex h-8 items-center gap-2 rounded border border-mono-border bg-mono-card px-2.5 text-left hover:bg-mono-elevated"
              >
                <div className="flex h-5 w-5 items-center justify-center rounded bg-mono-white font-mono text-[10px] font-bold text-mono-black">
                  {user.fullName.slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden sm:block">
                  <div className="text-[11px] font-medium leading-none text-mono-white">
                    {user.fullName}
                  </div>
                  <div className="mt-0.5 font-mono text-[9px] leading-none text-mono-grey">
                    {user.roleName}
                  </div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-md border border-mono-border bg-mono-secondary p-3 shadow-2xl z-50">
                  <div className="border-b border-mono-border pb-2.5">
                    <div className="text-xs font-semibold text-mono-white">{user.fullName}</div>
                    <div className="text-[11px] text-mono-grey">{user.email}</div>
                    <div className="mt-1 font-mono text-[10px] text-mono-muted">
                      {user.department}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-col gap-1">
                    <div className="px-2 py-1 font-mono text-[10px] uppercase text-mono-muted">
                      Switch Active Role
                    </div>
                    {ROLE_SWITCH_OPTIONS.map((r) => (
                      <button
                        key={r.username}
                        type="button"
                        onClick={async () => {
                          await login(r.username, r.pass);
                          setProfileOpen(false);
                        }}
                        className={`flex items-center justify-between rounded px-2 py-1.5 text-left text-xs transition ${
                          user.username === r.username
                            ? 'bg-mono-elevated font-medium text-mono-white'
                            : 'text-mono-grey hover:bg-mono-card hover:text-mono-white'
                        }`}
                      >
                        <span>{r.label}</span>
                        {user.username === r.username && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        )}
                      </button>
                    ))}
                    <div className="my-1 border-t border-mono-border" />
                    <Link
                      href="/users"
                      onClick={() => setProfileOpen(false)}
                      className="rounded px-2 py-1.5 text-xs text-mono-text hover:bg-mono-elevated"
                    >
                      RBAC & Audit Logs
                    </Link>
                    <Link
                      href="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="rounded px-2 py-1.5 text-xs text-mono-text hover:bg-mono-elevated"
                    >
                      System Settings
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 lg:p-6">{children}</main>
      </div>

      {/* Live WebSocket Alert Toasts */}
      <div className="fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="enterprise-card rounded-md p-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <SeverityBadge severity={t.severity} />
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-mono-muted hover:text-mono-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs font-medium text-mono-white">{t.title}</p>
            <p className="mt-0.5 font-mono text-[10px] text-mono-muted">
              Telemetry Feed • {new Date(t.timestamp).toLocaleTimeString()}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
