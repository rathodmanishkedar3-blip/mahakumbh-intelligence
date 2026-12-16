'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpDown, ArrowUpRight, Search, Users } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { getChartPalette } from '@/lib/chartTheme';
import { DensityBadge, KpiCard, SimulatedTag, TablePagination } from '@/components/ui/Badges';
import { CommandMap } from '@/components/gis/CommandMap';

interface PopulationResponse {
  demoMode: boolean;
  isSimulated: boolean;
  summary: {
    totalPopulation: number;
    totalCapacity: number;
    overallOccupancyPct: number;
    netFlowPerHr: number;
    totalIncomingPerHr: number;
    totalOutgoingPerHr: number;
    lastUpdatedAt: string;
  };
  zones: Array<{
    id: string;
    code: string;
    name: string;
    sector: string;
    capacity: number;
    estimatedPopulation: number;
    occupancyPct: number;
    densityLevel: string;
    densityPerSqm: number;
    incomingRatePerHr: number;
    outgoingRatePerHr: number;
    dataSource: string;
    confidence: number;
    isSimulated: boolean;
    updatedAt: string;
  }>;
  trends: Array<{
    timestamp: string;
    totalPopulation: number;
    totalIncoming: number;
    totalOutgoing: number;
    avgOccupancyPct: number;
  }>;
}

type SortKey = 'code' | 'estimatedPopulation' | 'capacity' | 'occupancyPct';

export default function PopulationPage() {
  const { telemetryTick, resolvedTheme } = useCommand();
  const chart = getChartPalette(resolvedTheme);
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('occupancyPct');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [data, setData] = useState<PopulationResponse | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<PopulationResponse>(`/population?zoneId=${selectedZone}`);
    setData(res);
  }, [selectedZone]);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const filteredSortedZones = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const list = data.zones.filter(
      (z) =>
        !q ||
        z.name.toLowerCase().includes(q) ||
        z.code.toLowerCase().includes(q) ||
        z.sector.toLowerCase().includes(q),
    );
    return [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [data, search, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedZones.length / pageSize));
  const pagedZones = filteredSortedZones.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(k);
      setSortDir('desc');
    }
    setPage(1);
  };

  if (!data) {
    return <div className="enterprise-card h-64 animate-pulse rounded-md" />;
  }

  const trendData = data.trends.map((t) => ({
    time: new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    population: t.totalPopulation,
    incoming: t.totalIncoming,
    outgoing: t.totalOutgoing,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Population Distribution</h1>
            <SimulatedTag label="SIMULATED ESTIMATES" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Zone-wise simulated occupancy, capacity utilization, net inflow/outflow, and data confidence.
          </p>
        </div>

        <select
          value={selectedZone}
          onChange={(e) => setSelectedZone(e.target.value)}
          className="h-8 rounded border border-mono-border bg-mono-secondary px-3 text-xs text-mono-white outline-none focus:border-mono-grey"
        >
          <option value="all">All Mela Zones</option>
          {data.zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.code} — {z.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Estimated Occupancy"
          value={data.summary.totalPopulation.toLocaleString()}
          subtext={`${data.summary.overallOccupancyPct}% of ${data.summary.totalCapacity.toLocaleString()} capacity`}
          icon={<Users className="h-4 w-4" />}
          simulated
        />
        <KpiCard
          title="Incoming Rate"
          value={`${data.summary.totalIncomingPerHr.toLocaleString()}/hr`}
          subtext="Gate & corridor inflow"
          icon={<ArrowUpRight className="h-4 w-4" />}
        />
        <KpiCard
          title="Outgoing Rate"
          value={`${data.summary.totalOutgoingPerHr.toLocaleString()}/hr`}
          subtext="Dispersal outflow"
          icon={<ArrowDownRight className="h-4 w-4" />}
        />
        <KpiCard
          title="Net Accumulation"
          value={`${data.summary.netFlowPerHr >= 0 ? '+' : ''}${data.summary.netFlowPerHr.toLocaleString()}/hr`}
          subtext={`Updated ${new Date(data.summary.lastUpdatedAt).toLocaleTimeString()}`}
          icon={<Users className="h-4 w-4" />}
          statusDot={data.summary.netFlowPerHr > 0 ? 'warning' : 'healthy'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <CommandMap
            heightClass="h-[360px]"
            initialLayers={{
              heatmap: true,
              density: true,
              boundaries: true,
              locations: false,
              incidents: false,
              gates: false,
              roads: false,
              movement: false,
            }}
          />
        </div>
        <div className="enterprise-card rounded-md p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Population & Inflow / Outflow Curve
            </h2>
            <SimulatedTag />
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="time" stroke={chart.axis} tick={{ fontSize: 10 }} />
                <YAxis
                  stroke={chart.axis}
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip contentStyle={chart.tooltipStyle} />
                <Area type="monotone" dataKey="population" stroke={chart.primaryStroke} fill={`${chart.primaryStroke}1a`} name="Est. Population" />
                <Area type="monotone" dataKey="incoming" stroke={chart.secondaryStroke} fill={`${chart.secondaryStroke}14`} name="Incoming /hr" />
                <Area type="monotone" dataKey="outgoing" stroke={chart.mutedStroke} fill={`${chart.mutedStroke}10`} name="Outgoing /hr" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Zone Population Table with Search, Sorting & Pagination */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
            Zone Population Telemetry
          </h2>
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-mono-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter zones..."
              className="h-7 w-full rounded border border-mono-border bg-mono-black pl-8 pr-2.5 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('code')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Zone <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('estimatedPopulation')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Est. Population <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('capacity')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Capacity <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('occupancyPct')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Occupancy % <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">In / Out (/hr)</th>
                <th className="px-4 py-2.5">Density</th>
                <th className="px-4 py-2.5">Source & Confidence</th>
                <th className="px-4 py-2.5">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border/60">
              {pagedZones.map((z) => (
                <tr key={z.id} className="hover:bg-mono-elevated/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-mono-white">
                      <span className="mr-1.5 font-mono text-mono-grey">{z.code}</span>
                      {z.name}
                    </div>
                    <div className="text-[11px] text-mono-muted">{z.sector}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-white tabular-nums">
                    {z.estimatedPopulation.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-grey tabular-nums">
                    {z.capacity.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-mono-white tabular-nums">
                    {z.occupancyPct}%
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-text tabular-nums">
                    +{z.incomingRatePerHr.toLocaleString()} / -{z.outgoingRatePerHr.toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <DensityBadge level={z.densityLevel} />
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-grey">
                    {z.dataSource} ({Math.round(z.confidence * 100)}%)
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-muted tabular-nums">
                    {new Date(z.updatedAt).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalItems={filteredSortedZones.length}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
