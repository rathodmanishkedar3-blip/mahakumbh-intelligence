'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Gauge, Save } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { DensityBadge, SimulatedTag } from '@/components/ui/Badges';
import { DensityThresholds } from '@/types';

interface DensityResponse {
  demoMode: boolean;
  isSimulated: boolean;
  thresholds: DensityThresholds;
  warnings: Array<{
    zoneId: string;
    zoneName: string;
    densityLevel: string;
    occupancyPct: number;
    densityPerSqm: number;
    message: string;
  }>;
  zones: Array<{
    id: string;
    code: string;
    name: string;
    sector: string;
    capacity: number;
    currentPopulation: number;
    occupancyPct: number;
    densityPerSqm: number;
    densityStatus: string;
    dataSource: string;
    confidence: number;
    updatedAt: string;
  }>;
  history: Array<{
    observed_at: string;
    zone_id: string;
    zone_name: string;
    density_per_sqm: number;
    congestion_index: number;
  }>;
}

export default function DensityPage() {
  const { telemetryTick, hasPermission } = useCommand();
  const [data, setData] = useState<DensityResponse | null>(null);
  const [thresholds, setThresholds] = useState<DensityThresholds | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const canConfigure = hasPermission('density:config');

  const load = useCallback(async () => {
    const res = await apiFetch<DensityResponse>('/density');
    setData(res);
    setThresholds((prev) => prev || res.thresholds);
  }, []);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thresholds) return;
    setSaving(true);
    setMsg(null);
    try {
      await apiFetch('/density/thresholds', {
        method: 'PUT',
        body: JSON.stringify(thresholds),
      });
      setMsg('Thresholds updated and zones reclassified.');
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  if (!data || !thresholds) {
    return <div className="enterprise-card h-64 animate-pulse rounded-md" />;
  }

  const byTime = new Map<string, { time: string; avgDensity: number; count: number }>();
  for (const h of [...data.history].reverse()) {
    const label = new Date(h.observed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const curr = byTime.get(label) || { time: label, avgDensity: 0, count: 0 };
    curr.avgDensity += Number(h.density_per_sqm);
    curr.count += 1;
    byTime.set(label, curr);
  }
  const historySeries = Array.from(byTime.values()).map((v) => ({
    time: v.time,
    avgDensity: Number((v.avgDensity / v.count).toFixed(2)),
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Crowd Density Monitoring</h1>
            <SimulatedTag label="SIMULATED READINGS" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Real-time simulated crowd density (pax/m²), critical congestion warnings, and classification thresholds.
          </p>
        </div>
      </div>

      {data.warnings.length > 0 && (
        <div className="space-y-2">
          {data.warnings.map((w) => (
            <div
              key={w.zoneId}
              className={`enterprise-card flex items-center justify-between rounded-md px-4 py-2.5 text-xs ${
                w.densityLevel === 'critical'
                  ? 'border-red-500/45 text-red-300'
                  : 'border-amber-500/40 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="font-medium">{w.message}</span>
              </div>
              <DensityBadge level={w.densityLevel} />
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.zones.map((z) => (
          <div key={z.id} className="enterprise-card rounded-md p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] text-mono-grey">
                  {z.code} • {z.sector}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-mono-white">{z.name}</div>
              </div>
              <DensityBadge level={z.densityStatus} />
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <div className="font-mono text-xl font-semibold text-mono-white tabular-nums">
                {z.densityPerSqm} <span className="text-xs font-normal text-mono-muted">pax/m²</span>
              </div>
              <div className="font-mono text-xs text-mono-text tabular-nums">{z.occupancyPct}%</div>
            </div>

            <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-mono-elevated">
              <div
                className={`h-full ${
                  z.densityStatus === 'critical'
                    ? 'bg-red-500'
                    : z.densityStatus === 'high'
                    ? 'bg-amber-400'
                    : 'bg-mono-white'
                }`}
                style={{ width: `${Math.min(100, z.occupancyPct)}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-mono-muted">
              <span>{z.currentPopulation.toLocaleString()} pax</span>
              <span>{new Date(z.updatedAt).toLocaleTimeString()}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="enterprise-card rounded-md p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Historical Average Crowd Density (pax/m²)
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="time" stroke="#707070" tick={{ fontSize: 10 }} />
                <YAxis stroke="#707070" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="avgDensity"
                  stroke="#ffffff"
                  strokeWidth={2}
                  dot={false}
                  name="Avg Density (pax/m²)"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <form onSubmit={handleSaveThresholds} className="enterprise-card rounded-md p-4 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-mono-border pb-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-mono-white">
              <Gauge className="h-4 w-4 text-mono-grey" />
              Classification Thresholds
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-mono text-[10px] uppercase text-mono-grey">
                Low Max (%)
              </label>
              <input
                type="number"
                value={thresholds.lowMaxPct}
                disabled={!canConfigure}
                onChange={(e) => setThresholds({ ...thresholds, lowMaxPct: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-mono-grey">
                Moderate Max (%)
              </label>
              <input
                type="number"
                value={thresholds.moderateMaxPct}
                disabled={!canConfigure}
                onChange={(e) =>
                  setThresholds({ ...thresholds, moderateMaxPct: Number(e.target.value) })
                }
                className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-mono-grey">
                Critical Min (%)
              </label>
              <input
                type="number"
                value={thresholds.criticalMinPct}
                disabled={!canConfigure}
                onChange={(e) =>
                  setThresholds({
                    ...thresholds,
                    highMaxPct: Number(e.target.value),
                    criticalMinPct: Number(e.target.value),
                  })
                }
                className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-mono-grey">
                Critical pax/m²
              </label>
              <input
                type="number"
                step="0.1"
                value={thresholds.criticalSqmDensity}
                disabled={!canConfigure}
                onChange={(e) =>
                  setThresholds({ ...thresholds, criticalSqmDensity: Number(e.target.value) })
                }
                className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey disabled:opacity-60"
              />
            </div>
          </div>

          {msg && (
            <div className="mt-3 rounded border border-mono-border bg-mono-secondary px-3 py-2 text-xs text-mono-white">
              {msg}
            </div>
          )}

          {canConfigure ? (
            <button
              type="submit"
              disabled={saving}
              className="mt-4 flex h-9 w-full items-center justify-center gap-2 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black transition hover:bg-mono-light disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Applying...' : 'Apply & Reclassify Zones'}
            </button>
          ) : (
            <p className="mt-3 text-[11px] text-mono-muted">
              Your current role has read-only access to threshold settings.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
