'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Flame,
  HeartPulse,
  Layers,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { CommandMap } from '@/components/gis/CommandMap';
import {
  DensityBadge,
  IncidentStatusBadge,
  KpiCard,
  SeverityBadge,
  SimulatedTag,
} from '@/components/ui/Badges';
import { Zone } from '@/types';

interface OverviewResponse {
  demoMode: boolean;
  isSimulated: boolean;
  generatedAt: string;
  kpis: {
    estimatedVisitors: number;
    totalCapacity: number;
    overallOccupancyPct: number;
    totalZones: number;
    lowDensityZones: number;
    moderateDensityZones: number;
    highDensityZones: number;
    criticalDensityZones: number;
    activeIncidents: number;
    activeAlerts: number;
    medicalFacilitiesTotal: number;
    medicalFacilitiesAvailable: number;
  };
  densityDistribution: Array<{ level: string; label: string; count: number; color: string }>;
  populationTrend: Array<{ timestamp: string; totalPopulation: number; avgOccupancyPct: number }>;
  zones: Array<Zone & { current_population?: number; occupancy_pct?: number; density_status?: string }>;
  recentIncidents: Array<Record<string, any>>;
  recentAlerts: Array<Record<string, any>>;
  activityFeed: Array<Record<string, any>>;
  eventInfo: {
    eventName: string;
    operationalStatus: string;
    dataClassification: string;
    nextKeyBathingWindow: string;
  };
  readinessMatrix?: {
    securityOperational: number;
    securityTotal: number;
    medicalOperational: number;
    medicalTotal: number;
    utilityOperational: number;
    utilityTotal: number;
    surgeForecasts: Array<{
      zoneId: string;
      code: string;
      name: string;
      netInflowPerHr: number;
      hoursToFull: number;
      occupancyPct: number;
    }>;
  };
}

export default function DashboardPage() {
  const { telemetryTick } = useCommand();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<OverviewResponse>('/dashboard/overview');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  if (error) {
    return (
      <div className="enterprise-card rounded-md border-red-500/40 p-4 text-sm text-red-400">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="enterprise-card h-24 animate-pulse rounded-md" />
        ))}
      </div>
    );
  }

  const { kpis } = data;
  const trendChartData = data.populationTrend.map((t) => ({
    time: new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    population: t.totalPopulation,
    occupancy: t.avgOccupancyPct,
  }));

  const zoneCompareData = data.zones.map((z) => ({
    code: z.code,
    name: z.name,
    population: Number(z.current_population ?? z.currentPopulation ?? 0),
    capacity: Number(z.capacity),
  }));

  const monoDensityColors: Record<string, string> = {
    low: '#22c55e',
    moderate: '#a0a0a0',
    high: '#f59e0b',
    critical: '#ef4444',
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded border border-mono-border bg-white p-0.5">
            <img
              src="/kumbh360-logo.jpg"
              alt="Kumbh 360 Nashik"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-tight text-mono-white">
                Kumbh 360 — Operations Overview
              </h1>
              <SimulatedTag label="SIMULATED DATA" />
            </div>
            <p className="mt-0.5 text-xs text-mono-grey">
              {data.eventInfo.eventName} • {data.eventInfo.operationalStatus}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline font-mono text-[11px] text-mono-muted">
            SYNC {new Date(data.generatedAt).toLocaleTimeString()}
          </span>
          <Link
            href="/live-map"
            className="inline-flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-semibold text-mono-black transition hover:bg-mono-light"
          >
            Open Live GIS <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-8">
        <div className="col-span-2">
          <KpiCard
            title="Estimated Visitors"
            value={kpis.estimatedVisitors.toLocaleString()}
            subtext={`${kpis.overallOccupancyPct}% of ${kpis.totalCapacity.toLocaleString()} total capacity`}
            icon={<Users className="h-4 w-4" />}
            statusDot="neutral"
            simulated
          />
        </div>
        <KpiCard
          title="Monitored Zones"
          value={kpis.totalZones}
          subtext="Nashik & Trimbak"
          icon={<Layers className="h-4 w-4" />}
          statusDot="neutral"
        />
        <KpiCard
          title="Low Density"
          value={kpis.lowDensityZones}
          subtext="Nominal flow"
          icon={<Activity className="h-4 w-4" />}
          statusDot="healthy"
        />
        <KpiCard
          title="High Density"
          value={kpis.highDensityZones}
          subtext="75–90% cap"
          icon={<AlertTriangle className="h-4 w-4" />}
          statusDot={kpis.highDensityZones > 0 ? 'warning' : 'healthy'}
        />
        <KpiCard
          title="Critical Zones"
          value={kpis.criticalDensityZones}
          subtext=">90% threshold"
          icon={<ShieldAlert className="h-4 w-4" />}
          statusDot={kpis.criticalDensityZones > 0 ? 'critical' : 'healthy'}
        />
        <KpiCard
          title="Active Alerts"
          value={kpis.activeAlerts}
          subtext={`${kpis.activeIncidents} open incidents`}
          icon={<AlertTriangle className="h-4 w-4" />}
          statusDot={kpis.activeAlerts > 0 ? 'warning' : 'healthy'}
        />
        <KpiCard
          title="Medical Ready"
          value={`${kpis.medicalFacilitiesAvailable}/${kpis.medicalFacilitiesTotal}`}
          subtext="Hospitals & camps"
          icon={<HeartPulse className="h-4 w-4" />}
          statusDot="healthy"
        />
      </div>

      {/* Central GIS Theater + Zone Status */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-mono-grey">
              Geospatial Operations Theater — Nashik & Trimbakeshwar
            </span>
            <span className="font-mono text-[10px] text-mono-muted">
              Original Map Colors • Click polygons & markers
            </span>
          </div>
          <CommandMap heightClass="h-[540px]" defaultLayersOpen={false} />
        </div>

        <div className="enterprise-card flex flex-col rounded-md p-4 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-mono-border pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Zone Occupancy
            </h2>
            <SimulatedTag />
          </div>
          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1 max-h-[470px]">
            {data.zones.map((z) => {
              const pop = Number(z.current_population ?? z.currentPopulation ?? 0);
              const pct = Number(z.occupancy_pct ?? z.occupancyPct ?? 0);
              const status = String(z.density_status ?? z.densityStatus ?? 'low');
              return (
                <div
                  key={z.id}
                  className="rounded border border-mono-border bg-mono-secondary p-3 transition hover:border-[#454545]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-mono-white">
                      <span className="mr-1.5 font-mono text-mono-grey">{z.code}</span>
                      {z.name}
                    </span>
                    <DensityBadge level={status} />
                  </div>
                  <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-mono-elevated">
                    <div
                      className={`h-full ${
                        status === 'critical'
                          ? 'bg-red-500'
                          : status === 'high'
                          ? 'bg-amber-400'
                          : 'bg-mono-white'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-mono-grey tabular-nums">
                    <span>
                      {pop.toLocaleString()} / {Number(z.capacity).toLocaleString()}
                    </span>
                    <span className="text-mono-white">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Operational Readiness & Surge Forecast */}
      {data.readinessMatrix && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="enterprise-card rounded-md p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                Security & Control Posts
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-mono-white tabular-nums">
              {data.readinessMatrix.securityOperational} / {data.readinessMatrix.securityTotal} Active
            </div>
            <p className="mt-1 text-xs text-mono-muted">Police, Fire & Command Posts</p>
          </div>

          <div className="enterprise-card rounded-md p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                Medical & Trauma Grid
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-mono-white tabular-nums">
              {data.readinessMatrix.medicalOperational} / {data.readinessMatrix.medicalTotal} Operational
            </div>
            <p className="mt-1 text-xs text-mono-muted">Hospitals & Field Triage Camps</p>
          </div>

          <div className="enterprise-card rounded-md p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                Water & Sanitation
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-mono-white tabular-nums">
              {data.readinessMatrix.utilityOperational} / {data.readinessMatrix.utilityTotal} Nominal
            </div>
            <p className="mt-1 text-xs text-mono-muted">Hydration Kiosks & Sanitation</p>
          </div>

          <div className="enterprise-card rounded-md p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                Saturation Forecast
              </span>
              <SimulatedTag label="PROJECTED" />
            </div>
            {data.readinessMatrix.surgeForecasts.length > 0 ? (
              <div className="mt-2 space-y-1">
                {data.readinessMatrix.surgeForecasts.slice(0, 2).map((f) => (
                  <div key={f.zoneId} className="flex items-center justify-between font-mono text-xs">
                    <span className="text-amber-300">
                      {f.code} ({f.occupancyPct}%)
                    </span>
                    <span className="text-mono-white">
                      100% in ~{Math.round(f.hoursToFull * 60)}m
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-2 font-mono text-xs text-emerald-400">
                Stable (net outflow or &gt;8h buffer)
              </div>
            )}
          </div>
        </div>
      )}

      {/* Minimal Monochrome Charts */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="enterprise-card rounded-md p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Population Trend (12h)
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendChartData}>
                <defs>
                  <linearGradient id="monoPopGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ffffff" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#ffffff" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="time" stroke="#707070" tick={{ fontSize: 10 }} />
                <YAxis
                  stroke="#707070"
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="population"
                  stroke="#ffffff"
                  strokeWidth={1.75}
                  fill="url(#monoPopGrad)"
                  name="Simulated Visitors"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card rounded-md p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Zone Occupancy vs Capacity
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneCompareData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="code" stroke="#707070" tick={{ fontSize: 10 }} />
                <YAxis
                  stroke="#707070"
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Bar dataKey="population" fill="#e8e8e8" name="Simulated Pop" radius={[2, 2, 0, 0]} />
                <Bar dataKey="capacity" fill="#303030" name="Capacity" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card rounded-md p-4 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Density Breakdown
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.densityDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis type="number" stroke="#707070" tick={{ fontSize: 10 }} allowDecimals={false} />
                <YAxis type="category" dataKey="level" stroke="#a0a0a0" tick={{ fontSize: 10 }} width={64} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Bar dataKey="count" name="Zones" radius={[0, 2, 2, 0]}>
                  {data.densityDistribution.map((entry) => (
                    <Cell key={entry.level} fill={monoDensityColors[entry.level] || '#a0a0a0'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 rounded border border-mono-border bg-mono-secondary p-2.5 text-[11px] text-mono-grey">
            <span className="font-mono text-mono-white">Window:</span>{' '}
            {data.eventInfo.nextKeyBathingWindow}
          </div>
        </div>
      </div>

      {/* Bottom Operational Tables */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="enterprise-card rounded-md p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between border-b border-mono-border pb-2.5">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-mono-white">
              <Flame className="h-3.5 w-3.5 text-mono-grey" />
              Recent Emergency Incidents
            </h2>
            <Link href="/incidents" className="text-xs text-mono-grey hover:text-mono-white">
              Console →
            </Link>
          </div>
          <div className="space-y-2">
            {data.recentIncidents.map((inc) => (
              <div
                key={inc.id}
                className="flex items-start justify-between gap-3 rounded border border-mono-border bg-mono-secondary p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={inc.severity} />
                    <span className="font-mono text-[10px] text-mono-muted">{inc.id}</span>
                  </div>
                  <div className="mt-1.5 truncate text-xs font-medium text-mono-white">{inc.title}</div>
                  <div className="mt-0.5 text-[11px] text-mono-grey">
                    {inc.location_name} • {inc.responding_unit}
                  </div>
                </div>
                <IncidentStatusBadge status={inc.status} />
              </div>
            ))}
          </div>
        </div>

        <div className="enterprise-card rounded-md p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between border-b border-mono-border pb-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Operational Activity Log
            </h2>
            <Link href="/users" className="text-xs text-mono-grey hover:text-mono-white">
              Audit Trail →
            </Link>
          </div>
          <div className="divide-y divide-mono-border/70 rounded border border-mono-border bg-mono-secondary">
            {data.activityFeed.map((a) => (
              <div key={a.id} className="flex items-center justify-between px-3 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-mono-grey" />
                  <span className="truncate font-mono text-[11px] text-mono-white">{a.action}</span>
                  <span className="text-mono-muted">by {a.actor_username}</span>
                </div>
                <span className="ml-2 shrink-0 font-mono text-[10px] text-mono-muted tabular-nums">
                  {new Date(a.created_at).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
