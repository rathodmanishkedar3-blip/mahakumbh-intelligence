'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Database, Moon, Play, Radio, Save, Settings, Sun } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { ThemeMode, useCommand } from '@/context/CommandContext';
import { SimulatedTag } from '@/components/ui/Badges';

interface SettingsResponse {
  demoMode: boolean;
  dbDriver: string;
  eventBusTransport: string;
  simulationConfig: {
    demoMode: boolean;
    enabled: boolean;
    intervalMs: number;
    autoGenerateAlerts: boolean;
  };
  dataConnectors: Record<string, { label: string; status: string; mode: string }>;
}

export default function SettingsPage() {
  const { hasPermission, themeMode, resolvedTheme, setThemeMode } = useCommand();
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [simCfg, setSimCfg] = useState({
    enabled: true,
    intervalMs: 5000,
    autoGenerateAlerts: true,
  });
  const [msg, setMsg] = useState<string | null>(null);

  const canConfigure = hasPermission('*', 'density:config');

  const load = useCallback(async () => {
    const res = await apiFetch<SettingsResponse>('/settings');
    setData(res);
    setSimCfg({
      enabled: res.simulationConfig.enabled,
      intervalMs: res.simulationConfig.intervalMs,
      autoGenerateAlerts: res.simulationConfig.autoGenerateAlerts,
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSim = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/settings/simulation', {
        method: 'PUT',
        body: JSON.stringify(simCfg),
      });
      setMsg('Simulation configuration updated.');
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to update settings');
    }
  };

  const triggerManualTick = async () => {
    setMsg(null);
    const res = await apiFetch<{ totalPopulation: number; zonesUpdated: number }>(
      '/settings/simulation/tick',
      { method: 'POST' },
    );
    setMsg(
      `Manual simulation tick completed: ${res.zonesUpdated} zones updated (Total simulated visitors: ${res.totalPopulation.toLocaleString()}).`,
    );
  };

  if (!data) {
    return <div className="enterprise-card h-64 animate-pulse rounded-md" />;
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-mono-border pb-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-base font-semibold text-mono-white">System Settings & Connectors</h1>
          <SimulatedTag label="DEMO MODE" />
        </div>
        <p className="mt-0.5 text-xs text-mono-grey">
          Manage telemetry simulation intervals, persistence runtime, and authorized feed adapter readiness.
        </p>
      </div>

      {/* Theme Appearance Selector */}
      <div className="enterprise-card rounded-md p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border pb-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
              Display Theme (Morning White / Night Obsidian)
            </h2>
            <p className="mt-0.5 text-[11px] text-mono-grey">
              Auto mode switches to White during morning/day (06:00–18:59) and Obsidian at night (19:00–05:59).
            </p>
          </div>
          <span className="rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase text-mono-grey">
            Active: {resolvedTheme}
          </span>
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {(
            [
              { id: 'auto', label: 'Auto (Morning / Night)', desc: 'White 06:00–19:00 • Obsidian 19:00–06:00', icon: Clock },
              { id: 'white', label: 'White', desc: 'Crisp high-contrast daylight enterprise UI', icon: Sun },
              { id: 'obsidian', label: 'Obsidian', desc: 'Deep #080808 night command center UI', icon: Moon },
            ] as Array<{ id: ThemeMode; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((opt) => {
            const Icon = opt.icon;
            const active = themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setThemeMode(opt.id)}
                className={`rounded-md border p-3 text-left transition ${
                  active
                    ? 'border-mono-white bg-mono-elevated'
                    : 'border-mono-border bg-mono-secondary hover:border-mono-grey'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-semibold text-mono-white">
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                </div>
                <p className="mt-1 text-[11px] text-mono-grey">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleSaveSim} className="enterprise-card rounded-md p-4">
          <div className="flex items-center justify-between border-b border-mono-border pb-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-mono-white">
              <Radio className="h-4 w-4 text-mono-grey" />
              Telemetry Simulation Engine
            </h2>
            <SimulatedTag />
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <label className="flex items-center justify-between rounded border border-mono-border bg-mono-secondary p-3">
              <div>
                <div className="font-medium text-mono-white">Live Simulation Stream</div>
                <div className="text-[11px] text-mono-muted">
                  Updates simulated zone populations and broadcasts via WebSocket.
                </div>
              </div>
              <input
                type="checkbox"
                checked={simCfg.enabled}
                disabled={!canConfigure}
                onChange={(e) => setSimCfg({ ...simCfg, enabled: e.target.checked })}
                className="h-4 w-4 accent-white"
              />
            </label>

            <label className="flex items-center justify-between rounded border border-mono-border bg-mono-secondary p-3">
              <div>
                <div className="font-medium text-mono-white">Auto-Generate Demo Alerts</div>
                <div className="text-[11px] text-mono-muted">
                  Emits periodic simulated advisories for workflow testing.
                </div>
              </div>
              <input
                type="checkbox"
                checked={simCfg.autoGenerateAlerts}
                disabled={!canConfigure}
                onChange={(e) => setSimCfg({ ...simCfg, autoGenerateAlerts: e.target.checked })}
                className="h-4 w-4 accent-white"
              />
            </label>

            <div>
              <label className="block font-mono text-[10px] uppercase text-mono-grey">
                Telemetry Tick Interval (ms)
              </label>
              <input
                type="number"
                min={2000}
                max={60000}
                step={500}
                disabled={!canConfigure}
                value={simCfg.intervalMs}
                onChange={(e) => setSimCfg({ ...simCfg, intervalMs: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
              />
            </div>

            {msg && (
              <div className="rounded border border-mono-border bg-mono-secondary p-2.5 text-mono-white">
                {msg}
              </div>
            )}

            {canConfigure && (
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 font-semibold text-mono-black hover:bg-mono-light"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Settings
                </button>
                <button
                  type="button"
                  onClick={triggerManualTick}
                  className="flex h-8 items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-3 font-medium text-mono-white hover:bg-mono-elevated"
                >
                  <Play className="h-3.5 w-3.5" />
                  Trigger Manual Tick
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch('/settings/simulation/drill', { method: 'POST', body: JSON.stringify({}) });
                    setMsg('Simulated Critical Surge Drill dispatched cleanly to Live Alerts & Overview.');
                  }}
                  className="flex h-8 items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-3 font-medium text-red-400 hover:bg-red-500/20"
                >
                  Trigger Surge Drill
                </button>
              </div>
            )}
          </div>
        </form>

        <div className="space-y-4">
          <div className="enterprise-card rounded-md p-4">
            <div className="flex items-center gap-2 border-b border-mono-border pb-3">
              <Database className="h-4 w-4 text-mono-grey" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
                Runtime & Persistence
              </h2>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded border border-mono-border bg-mono-secondary p-3">
                <div className="font-mono text-[10px] uppercase text-mono-muted">DB Driver</div>
                <div className="mt-1 font-mono font-semibold text-mono-white uppercase">
                  {data.dbDriver} (PostGIS Ready)
                </div>
              </div>
              <div className="rounded border border-mono-border bg-mono-secondary p-3">
                <div className="font-mono text-[10px] uppercase text-mono-muted">Event Bus</div>
                <div className="mt-1 font-mono font-semibold text-emerald-400 uppercase">
                  {data.eventBusTransport}
                </div>
              </div>
            </div>
          </div>

          <div className="enterprise-card rounded-md p-4">
            <div className="flex items-center gap-2 border-b border-mono-border pb-3">
              <Settings className="h-4 w-4 text-mono-grey" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-mono-white">
                External Feed Adapters (Standby)
              </h2>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              {Object.entries(data.dataConnectors).map(([key, c]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded border border-mono-border bg-mono-secondary p-3"
                >
                  <div>
                    <div className="font-medium text-mono-white">{c.label}</div>
                    <div className="font-mono text-[10px] text-mono-muted">
                      Aggregate anonymous counts only (privacy-preserving)
                    </div>
                  </div>
                  <span className="rounded border border-mono-border bg-mono-card px-2 py-0.5 font-mono text-[10px] uppercase text-amber-300">
                    {c.mode}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
