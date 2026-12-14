'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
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
import { apiFetch, downloadCsvReport } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { SimulatedTag } from '@/components/ui/Badges';

interface AnalyticsResponse {
  demoMode: boolean;
  isSimulated: boolean;
  hourlyTrends: Array<{
    timestamp: string;
    totalPopulation: number;
    totalIncoming: number;
    totalOutgoing: number;
    avgOccupancyPct: number;
  }>;
  dailyEstimates: Array<{ day: string; visitors: number; capacityBaseline: number }>;
  zoneComparison: Array<{
    id: string;
    code: string;
    name: string;
    population: number;
    capacity: number;
    occupancyPct: number;
  }>;
  incidentFrequency: Array<{ type: string; count: number }>;
  alertSeverityBreakdown: Array<{ severity: string; count: number }>;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#a0a0a0',
  normal: '#525252',
};

export default function AnalyticsPage() {
  const { telemetryTick } = useCommand();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [zoneFilter, setZoneFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (zoneFilter !== 'all') params.set('zoneId', zoneFilter);
    if (fromDate) params.set('from', new Date(fromDate).toISOString());
    if (toDate) params.set('to', new Date(toDate).toISOString());
    const res = await apiFetch<AnalyticsResponse>(`/analytics?${params.toString()}`);
    setData(res);
  }, [zoneFilter, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const handleExport = async (type: 'zones' | 'alerts' | 'incidents') => {
    setExportMsg(null);
    try {
      await downloadCsvReport(type);
      setExportMsg(`Exported simulated ${type} CSV report.`);
    } catch (err) {
      setExportMsg(err instanceof Error ? err.message : 'Export failed');
    }
  };

  if (!data) {
    return <div className="enterprise-card h-64 animate-pulse rounded-md" />;
  }

  const hourlyData = data.hourlyTrends.map((h) => ({
    time: new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    population: h.totalPopulation,
    occupancy: h.avgOccupancyPct,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Analytics & Reports</h1>
            <SimulatedTag label="SIMULATED ANALYTICS" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Hourly population curves, multi-day visitor trajectory, zone comparisons, and CSV report exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('zones')}
            className="flex h-8 items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 text-xs font-medium text-mono-white hover:bg-mono-elevated"
          >
            <Download className="h-3.5 w-3.5 text-mono-grey" />
            Zones CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('alerts')}
            className="flex h-8 items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 text-xs font-medium text-mono-white hover:bg-mono-elevated"
          >
            <Download className="h-3.5 w-3.5 text-mono-grey" />
            Alerts CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('incidents')}
            className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black hover:bg-mono-light"
          >
            <Download className="h-3.5 w-3.5" />
            Incidents CSV
          </button>
        </div>
      </div>

      {exportMsg && (
        <div className="enterprise-card rounded-md px-3.5 py-2 text-xs text-mono-white">
          {exportMsg}
        </div>
      )}

      {/* Filter Bar */}
      <div className="enterprise-card flex flex-wrap items-end gap-3 rounded-md p-3 text-xs">
        <div>
          <label className="block font-mono text-[10px] uppercase text-mono-grey">Zone Scope</label>
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="mt-1 h-8 rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
          >
            <option value="all">All Zones</option>
            {data.zoneComparison.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} — {z.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-mono text-[10px] uppercase text-mono-grey">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 h-8 rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
          />
        </div>
        <div>
          <label className="block font-mono text-[10px] uppercase text-mono-grey">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 h-8 rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
          />
        </div>
        {(fromDate || toDate || zoneFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setZoneFilter('all');
              setFromDate('');
              setToDate('');
            }}
            className="h-8 rounded border border-mono-border px-3 text-mono-grey hover:text-mono-white"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="enterprise-card rounded-md p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Hourly Population Trend
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyData}>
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
                <Area type="monotone" dataKey="population" stroke="#ffffff" fill="#ffffff1a" name="Population" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card rounded-md p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Daily Visitor Trajectory
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailyEstimates}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="day" stroke="#707070" tick={{ fontSize: 10 }} />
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
                <Bar dataKey="visitors" fill="#e8e8e8" name="Simulated Visitors" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card rounded-md p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Zone Occupancy Comparison (%)
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.zoneComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="code" stroke="#707070" tick={{ fontSize: 10 }} />
                <YAxis stroke="#707070" tick={{ fontSize: 10 }} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Bar dataKey="occupancyPct" fill="#a0a0a0" name="Occupancy %" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="enterprise-card rounded-md p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Incident Frequency & Alert Severity
            </h2>
            <SimulatedTag />
          </div>
          <div className="grid h-60 grid-cols-2 gap-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.incidentFrequency}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="type" stroke="#707070" tick={{ fontSize: 9 }} />
                <YAxis stroke="#707070" tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Bar dataKey="count" fill="#e8e8e8" name="Incidents" />
              </BarChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.alertSeverityBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="severity" stroke="#707070" tick={{ fontSize: 10 }} />
                <YAxis stroke="#707070" tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Bar dataKey="count" name="Alerts">
                  {data.alertSeverityBreakdown.map((e) => (
                    <Cell key={e.severity} fill={SEVERITY_COLORS[e.severity] || '#a0a0a0'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
