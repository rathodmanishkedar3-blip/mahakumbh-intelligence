'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Compass, Gauge, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { DensityBadge, KpiCard, SimulatedTag } from '@/components/ui/Badges';
import { CommandMap } from '@/components/gis/CommandMap';

interface MovementResponse {
  demoMode: boolean;
  isSimulated: boolean;
  summary: {
    totalFlowPerMin: number;
    avgVelocityMps: number;
    bottleneckCorridors: number;
    monitoredCorridors: number;
  };
  corridors: Array<{
    id: number;
    corridorId: string;
    corridorName: string;
    fromZoneName: string;
    toZoneName: string;
    flowRatePerMin: number;
    velocityMps: number;
    congestionLevel: string;
    observedAt: string;
  }>;
  zoneFlows: Array<{
    zoneId: string;
    code: string;
    name: string;
    incomingRatePerHr: number;
    outgoingRatePerHr: number;
    netRatePerHr: number;
    occupancyPct: number;
    densityStatus: string;
  }>;
}

export default function MovementPage() {
  const { telemetryTick } = useCommand();
  const [data, setData] = useState<MovementResponse | null>(null);
  const [sortField, setSortField] = useState<'flowRatePerMin' | 'velocityMps'>('flowRatePerMin');
  const [sortAsc, setSortAsc] = useState(false);

  const load = useCallback(async () => {
    const res = await apiFetch<MovementResponse>('/movement');
    setData(res);
  }, []);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const sortedCorridors = useMemo(() => {
    if (!data) return [];
    return [...data.corridors].sort((a, b) =>
      sortAsc ? a[sortField] - b[sortField] : b[sortField] - a[sortField],
    );
  }, [data, sortField, sortAsc]);

  if (!data) {
    return <div className="enterprise-card h-64 animate-pulse rounded-md" />;
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-mono-border pb-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-base font-semibold text-mono-white">Crowd Movement Analytics</h1>
          <SimulatedTag label="SIMULATED FLOW CORRIDORS" />
        </div>
        <p className="mt-0.5 text-xs text-mono-grey">
          Corridor flow velocity (m/s), throughput (pax/min), bottleneck detection, and zone inflow/outflow balance.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Corridor Throughput"
          value={`${data.summary.totalFlowPerMin.toLocaleString()}/min`}
          icon={<TrendingUp className="h-4 w-4" />}
          simulated
        />
        <KpiCard
          title="Avg Pedestrian Velocity"
          value={`${data.summary.avgVelocityMps} m/s`}
          icon={<Gauge className="h-4 w-4" />}
        />
        <KpiCard
          title="Bottleneck Corridors"
          value={data.summary.bottleneckCorridors}
          icon={<Compass className="h-4 w-4" />}
          statusDot={data.summary.bottleneckCorridors > 0 ? 'critical' : 'healthy'}
        />
        <KpiCard
          title="Monitored Corridors"
          value={data.summary.monitoredCorridors}
          icon={<Compass className="h-4 w-4" />}
          statusDot="healthy"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <CommandMap
            heightClass="h-[360px]"
            initialLayers={{
              movement: true,
              boundaries: true,
              roads: true,
              heatmap: false,
              density: false,
              locations: false,
              incidents: false,
              gates: true,
            }}
          />
        </div>
        <div className="enterprise-card rounded-md p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Zone Inflow vs Outflow (/hr)
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.zoneFlows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="code" stroke="#707070" tick={{ fontSize: 10 }} />
                <YAxis stroke="#707070" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#303030',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Bar dataKey="incomingRatePerHr" fill="#ffffff" name="Incoming /hr" radius={[2, 2, 0, 0]} />
                <Bar dataKey="outgoingRatePerHr" fill="#525252" name="Outgoing /hr" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="flex items-center justify-between border-b border-mono-border px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
            Active Movement Corridors
          </h2>
          <SimulatedTag />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-4 py-2.5">Corridor</th>
                <th className="px-4 py-2.5">Origin → Destination</th>
                <th className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortField === 'flowRatePerMin') setSortAsc(!sortAsc);
                      else {
                        setSortField('flowRatePerMin');
                        setSortAsc(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-mono-white"
                  >
                    Flow Rate <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortField === 'velocityMps') setSortAsc(!sortAsc);
                      else {
                        setSortField('velocityMps');
                        setSortAsc(true);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-mono-white"
                  >
                    Velocity <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Congestion</th>
                <th className="px-4 py-2.5">Observed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border/60">
              {sortedCorridors.map((c) => (
                <tr key={c.corridorId} className="hover:bg-mono-elevated/40">
                  <td className="px-4 py-3 font-medium text-mono-white">
                    <span className="mr-1.5 font-mono text-mono-grey">{c.corridorId}</span>
                    {c.corridorName}
                  </td>
                  <td className="px-4 py-3 text-mono-text">
                    {c.fromZoneName} → {c.toZoneName}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-white tabular-nums">
                    {c.flowRatePerMin} pax/min
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-text tabular-nums">{c.velocityMps} m/s</td>
                  <td className="px-4 py-3">
                    <DensityBadge
                      level={
                        c.congestionLevel === 'bottleneck'
                          ? 'critical'
                          : c.congestionLevel === 'heavy'
                          ? 'high'
                          : c.congestionLevel === 'moderate'
                          ? 'moderate'
                          : 'low'
                      }
                    />
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-muted tabular-nums">
                    {new Date(c.observedAt).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
