'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AlertSeverity, AlertStatus, DensityLevel, IncidentStatus, LocationStatus } from '@/types';

export function SimulatedTag({ label = 'SIMULATED' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-mono-grey">
      <span className="h-1 w-1 rounded-full bg-mono-grey" />
      {label}
    </span>
  );
}

export function DensityBadge({ level }: { level: DensityLevel | string }) {
  const map: Record<string, { label: string; dot: string; text: string }> = {
    low: { label: 'LOW', dot: 'bg-emerald-500', text: 'text-mono-text' },
    moderate: { label: 'MODERATE', dot: 'bg-amber-500', text: 'text-mono-text' },
    high: { label: 'HIGH', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
    critical: { label: 'CRITICAL', dot: 'bg-red-500', text: 'text-red-600 dark:text-red-300' },
  };
  const cfg = map[level] || map.low;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: AlertSeverity | string }) {
  const map: Record<string, { dot: string; cls: string }> = {
    critical: { dot: 'bg-red-500', cls: 'border-red-500/40 text-red-600 dark:text-red-300' },
    high: { dot: 'bg-amber-500', cls: 'border-amber-500/40 text-amber-700 dark:text-amber-300' },
    medium: { dot: 'bg-amber-500', cls: 'border-mono-border text-mono-text' },
    normal: { dot: 'bg-mono-grey', cls: 'border-mono-border text-mono-grey' },
  };
  const cfg = map[severity] || map.normal;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${cfg.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {severity}
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus | string }) {
  const map: Record<string, { dot: string; text: string }> = {
    active: { dot: 'bg-red-500', text: 'text-red-600 dark:text-red-300' },
    acknowledged: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-200' },
    assigned: { dot: 'bg-mono-white', text: 'text-mono-white' },
    resolved: { dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  };
  const cfg = map[status] || map.active;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {status}
    </span>
  );
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus | string }) {
  const map: Record<string, { dot: string; text: string }> = {
    open: { dot: 'bg-red-500', text: 'text-red-600 dark:text-red-300' },
    dispatched: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
    on_site: { dot: 'bg-amber-500', text: 'text-mono-white' },
    contained: { dot: 'bg-mono-grey', text: 'text-mono-text' },
    closed: { dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  };
  const cfg = map[status] || map.open;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {status.replace('_', ' ')}
    </span>
  );
}

export function LocationStatusBadge({ status }: { status: LocationStatus | string }) {
  const map: Record<string, { dot: string; text: string }> = {
    operational: { dot: 'bg-emerald-500', text: 'text-mono-text' },
    limited: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-200' },
    congested: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
    closed: { dot: 'bg-red-500', text: 'text-red-600 dark:text-red-300' },
  };
  const cfg = map[status] || map.operational;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {status}
    </span>
  );
}

export function KpiCard({
  title,
  value,
  subtext,
  icon,
  statusDot,
  simulated = false,
}: {
  title: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  statusDot?: 'healthy' | 'warning' | 'critical' | 'neutral';
  simulated?: boolean;
}) {
  const dotCls =
    statusDot === 'critical'
      ? 'bg-red-500'
      : statusDot === 'warning'
      ? 'bg-amber-500'
      : statusDot === 'healthy'
      ? 'bg-emerald-500'
      : 'bg-mono-grey';

  return (
    <div className="enterprise-card rounded-md p-4 transition-colors hover:border-mono-grey">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-mono-grey">
          {statusDot && <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />}
          {title}
        </span>
        <span className="text-mono-muted">{icon}</span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-mono text-2xl font-semibold tracking-tight text-mono-white tabular-nums">
          {value}
        </span>
        {simulated && <SimulatedTag />}
      </div>
      {subtext && <p className="mt-1.5 text-xs text-mono-muted">{subtext}</p>}
    </div>
  );
}

export function TablePagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (p: number) => void;
}) {
  if (totalItems === 0) return null;
  return (
    <div className="flex items-center justify-between border-t border-mono-border bg-mono-secondary px-4 py-2.5 text-xs text-mono-grey">
      <span className="font-mono text-[11px]">
        Page <b className="text-mono-white">{page}</b> of <b className="text-mono-white">{Math.max(1, totalPages)}</b> • {totalItems} records
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded border border-mono-border bg-mono-card px-2 py-1 text-[11px] text-mono-text hover:bg-mono-elevated disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded border border-mono-border bg-mono-card px-2 py-1 text-[11px] text-mono-text hover:bg-mono-elevated disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
