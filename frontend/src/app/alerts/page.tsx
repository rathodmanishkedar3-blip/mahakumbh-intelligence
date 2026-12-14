'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Radio, Search, UserPlus, X } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import {
  AlertStatusBadge,
  SeverityBadge,
  SimulatedTag,
  TablePagination,
} from '@/components/ui/Badges';
import { AlertCategory, AlertItem, AlertSeverity, Zone } from '@/types';

const ALERT_CATEGORIES: Array<{ value: AlertCategory; label: string }> = [
  { value: 'critical_density', label: 'Critical Crowd Density' },
  { value: 'traffic_congestion', label: 'Traffic Congestion' },
  { value: 'medical_emergency', label: 'Medical Emergency' },
  { value: 'fire_incident', label: 'Fire Incident' },
  { value: 'missing_person', label: 'Missing Person Report' },
  { value: 'blocked_route', label: 'Blocked Route' },
  { value: 'infrastructure_issue', label: 'Infrastructure Issue' },
  { value: 'operational_warning', label: 'General Operational Warning' },
];

export default function AlertsPage() {
  const { telemetryTick, hasPermission, refreshNotifications } = useCommand();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [selectedAlert, setSelectedAlert] = useState<AlertItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [sopBanner, setSopBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'critical_density' as AlertCategory,
    severity: 'high' as AlertSeverity,
    zoneId: 'Z-01',
    locationName: '',
    responsibleDepartment: 'Integrated Command & Control Centre',
  });

  const canWrite = hasPermission('alerts:write');
  const canAck = hasPermission('alerts:ack', 'alerts:write');

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (severityFilter !== 'all') params.set('severity', severityFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);

    const [aRes, zRes] = await Promise.all([
      apiFetch<{ alerts: AlertItem[] }>(`/alerts?${params.toString()}`),
      apiFetch<{ zones: Zone[] }>('/zones'),
    ]);
    setAlerts(aRes.alerts);
    setZones(zRes.zones);
    setSelectedAlert((prev) =>
      prev ? aRes.alerts.find((x) => x.id === prev.id) || null : null,
    );
  }, [severityFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter(
      (a) =>
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.locationName.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q),
    );
  }, [alerts, search]);

  const totalPages = Math.max(1, Math.ceil(filteredAlerts.length / pageSize));
  const pagedAlerts = filteredAlerts.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/alerts', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        category: 'critical_density',
        severity: 'high',
        zoneId: zones[0]?.id || 'Z-01',
        locationName: '',
        responsibleDepartment: 'Integrated Command & Control Centre',
      });
      await load();
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create alert');
    }
  };

  const handleAck = async (id: string) => {
    await apiFetch(`/alerts/${id}/acknowledge`, { method: 'POST' });
    await load();
    await refreshNotifications();
  };

  const handleAssign = async (id: string) => {
    const assignee = prompt('Assign alert to officer or unit:', 'Quick Response Unit Alpha (Demo)');
    if (!assignee) return;
    await apiFetch(`/alerts/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ assignedTo: assignee }),
    });
    await load();
    await refreshNotifications();
  };

  const handleResolve = async (id: string) => {
    const notes = prompt('Resolution summary:', 'Crowd flow stabilized and verified.');
    if (notes === null) return;
    await apiFetch(`/alerts/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolutionNotes: notes || 'Resolved' }),
    });
    await load();
    await refreshNotifications();
  };

  const handleSop = async (id: string, playbook: string) => {
    const res = await apiFetch<{ directive: string }>(`/alerts/${id}/sop`, {
      method: 'POST',
      body: JSON.stringify({ playbook }),
    });
    setSopBanner(`Executed ${res.directive} on ${id}`);
    await load();
    await refreshNotifications();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Live Alerts Console</h1>
            <SimulatedTag label="SIMULATED ALERT STREAM" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Monitor, acknowledge, assign, execute SOP directives, and resolve live operational alerts.
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black hover:bg-mono-light"
          >
            <Plus className="h-3.5 w-3.5" />
            Raise Alert
          </button>
        )}
      </div>

      {sopBanner && (
        <div className="enterprise-card flex items-center justify-between rounded-md px-3.5 py-2 text-xs text-mono-white">
          <span>{sopBanner}</span>
          <button type="button" onClick={() => setSopBanner(null)} className="text-mono-muted hover:text-mono-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="enterprise-card flex flex-wrap items-center gap-2.5 rounded-md p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mono-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search alert ID, title, or location..."
            className="h-8 w-full rounded border border-mono-border bg-mono-black pl-8 pr-3 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
          />
        </div>

        <select
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-mono-border bg-mono-black px-3 text-xs text-mono-text outline-none focus:border-mono-grey"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="normal">Normal</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-mono-border bg-mono-black px-3 text-xs text-mono-text outline-none focus:border-mono-grey"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="assigned">Assigned</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {/* Structured Alerts Table */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-4 py-2.5">Alert</th>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Zone / Location</th>
                <th className="px-4 py-2.5">Assigned Unit</th>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border/60">
              {pagedAlerts.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => setSelectedAlert(a)}
                  className="cursor-pointer transition hover:bg-mono-elevated/50"
                >
                  <td className="px-4 py-3">
                    <div className="font-mono text-[10px] text-mono-muted">
                      {a.id} • {a.category.replace('_', ' ').toUpperCase()}
                    </div>
                    <div className="mt-0.5 font-medium text-mono-white">{a.title}</div>
                  </td>
                  <td className="px-4 py-3">
                    <SeverityBadge severity={a.severity} />
                  </td>
                  <td className="px-4 py-3">
                    <AlertStatusBadge status={a.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-mono-text">{a.locationName}</div>
                    <div className="text-[11px] text-mono-muted">{a.zoneName || a.zoneId || 'General'}</div>
                  </td>
                  <td className="px-4 py-3 text-mono-grey">{a.assignedTo || 'Unassigned'}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-muted tabular-nums">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {canAck && a.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleAck(a.id)}
                          className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-amber-300 hover:bg-mono-elevated"
                        >
                          Ack
                        </button>
                      )}
                      {canWrite && a.status !== 'resolved' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSop(a.id, 'GATE_THROTTLE')}
                            className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-mono-white hover:bg-mono-elevated"
                          >
                            SOP: Gate Throttle
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSop(a.id, 'NDRF_EMS_DISPATCH')}
                            className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-amber-300 hover:bg-mono-elevated"
                          >
                            SOP: NDRF/EMS
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolve(a.id)}
                            className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-emerald-400 hover:bg-mono-elevated"
                          >
                            Resolve
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {pagedAlerts.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-mono-muted">
                    No alerts match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalItems={filteredAlerts.length}
          onPageChange={setPage}
        />
      </div>

      {/* Alert Detail Drawer */}
      {selectedAlert && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
          <div className="flex h-full w-full max-w-md flex-col border-l border-mono-border bg-mono-secondary p-5 shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <div>
                <div className="font-mono text-[10px] text-mono-muted">{selectedAlert.id}</div>
                <h2 className="text-sm font-semibold text-mono-white">Alert Detail Drawer</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlert(null)}
                className="rounded border border-mono-border p-1 text-mono-grey hover:text-mono-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={selectedAlert.severity} />
                <AlertStatusBadge status={selectedAlert.status} />
                <SimulatedTag />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-mono-white">{selectedAlert.title}</h3>
                <p className="mt-2 leading-relaxed text-mono-text">{selectedAlert.description}</p>
              </div>

              <div className="space-y-2 rounded border border-mono-border bg-mono-card p-3">
                <div className="flex justify-between">
                  <span className="text-mono-muted">Category</span>
                  <span className="font-mono text-mono-white uppercase">
                    {selectedAlert.category.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Location</span>
                  <span className="text-mono-white">{selectedAlert.locationName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Zone</span>
                  <span className="text-mono-white">{selectedAlert.zoneName || selectedAlert.zoneId || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Department</span>
                  <span className="text-mono-white">{selectedAlert.responsibleDepartment}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Assigned To</span>
                  <span className="text-mono-white">{selectedAlert.assignedTo || 'Unassigned'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Created</span>
                  <span className="font-mono text-mono-grey">{new Date(selectedAlert.createdAt).toLocaleString()}</span>
                </div>
                {selectedAlert.acknowledgedBy && (
                  <div className="flex justify-between">
                    <span className="text-mono-muted">Acknowledged By</span>
                    <span className="font-mono text-mono-text">{selectedAlert.acknowledgedBy}</span>
                  </div>
                )}
                {selectedAlert.resolutionNotes && (
                  <div className="border-t border-mono-border pt-2 text-emerald-400">
                    Resolution: {selectedAlert.resolutionNotes}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-mono-border pt-4">
                {canAck && selectedAlert.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleAck(selectedAlert.id)}
                    className="flex h-9 w-full items-center justify-center gap-2 rounded border border-mono-border bg-mono-card text-amber-300 hover:bg-mono-elevated"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Acknowledge Alert
                  </button>
                )}
                {canWrite && selectedAlert.status !== 'resolved' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAssign(selectedAlert.id)}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded border border-mono-border bg-mono-card text-mono-white hover:bg-mono-elevated"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Assign Officer / Unit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSop(selectedAlert.id, 'GATE_THROTTLE')}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded border border-mono-border bg-mono-card text-mono-text hover:bg-mono-elevated"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      Execute SOP: Gate Throttle
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolve(selectedAlert.id)}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded bg-mono-white font-semibold text-mono-black hover:bg-mono-light"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Resolved
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Raise Alert Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="enterprise-card w-full max-w-lg rounded-md p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-mono-white">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                Raise Operational Alert (Demo Mode)
              </h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-mono-muted hover:text-mono-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Title</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Gate North-1 Queue Surge"
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as AlertCategory })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  >
                    {ALERT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value as AlertSeverity })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="normal">Normal</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Zone</label>
                  <select
                    value={form.zoneId}
                    onChange={(e) => setForm({ ...form, zoneId: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.code} — {z.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Location Name</label>
                  <input
                    required
                    value={form.locationName}
                    onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                    placeholder="Specific gate or ghat point"
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">
                  Responsible Department
                </label>
                <input
                  required
                  value={form.responsibleDepartment}
                  onChange={(e) => setForm({ ...form, responsibleDepartment: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Description</label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded border border-mono-border bg-mono-black p-3 text-mono-white outline-none focus:border-mono-grey"
                />
              </div>

              {error && (
                <div className="rounded border border-red-500/40 bg-mono-secondary p-2 text-red-400">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-8 rounded border border-mono-border px-3 text-mono-grey hover:text-mono-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 rounded bg-mono-white px-4 font-semibold text-mono-black hover:bg-mono-light"
                >
                  Publish Alert
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
