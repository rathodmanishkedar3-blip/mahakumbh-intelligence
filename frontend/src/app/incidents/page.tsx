'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Flame, Navigation, Plus, Search, X } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import {
  IncidentStatusBadge,
  SeverityBadge,
  SimulatedTag,
  TablePagination,
} from '@/components/ui/Badges';
import { AlertCategory, AlertSeverity, IncidentItem, IncidentStatus, Zone } from '@/types';

export default function IncidentsPage() {
  const { telemetryTick, hasPermission } = useCommand();
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [selectedIncident, setSelectedIncident] = useState<IncidentItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    type: 'medical_emergency' as AlertCategory,
    severity: 'high' as AlertSeverity,
    zoneId: 'Z-01',
    locationName: '',
    respondingUnit: 'Quick Response Medical Team M-02 (Demo)',
    assignedOfficer: '',
  });

  const canWrite = hasPermission('incidents:write');
  const canUpdate = hasPermission('incidents:update', 'incidents:write');

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);

    const [iRes, zRes] = await Promise.all([
      apiFetch<{ incidents: IncidentItem[] }>(`/incidents?${params.toString()}`),
      apiFetch<{ zones: Zone[] }>('/zones'),
    ]);
    setIncidents(iRes.incidents);
    setZones(zRes.zones);
    setSelectedIncident((prev) =>
      prev ? iRes.incidents.find((x) => x.id === prev.id) || null : null,
    );
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter(
      (i) =>
        !q ||
        i.title.toLowerCase().includes(q) ||
        i.locationName.toLowerCase().includes(q) ||
        i.id.toLowerCase().includes(q) ||
        i.respondingUnit.toLowerCase().includes(q),
    );
  }, [incidents, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedIncidents = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          assignedOfficer: form.assignedOfficer.trim() || null,
        }),
      });
      setModalOpen(false);
      setForm({
        title: '',
        description: '',
        type: 'medical_emergency',
        severity: 'high',
        zoneId: zones[0]?.id || 'Z-01',
        locationName: '',
        respondingUnit: 'Quick Response Medical Team M-02 (Demo)',
        assignedOfficer: '',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log incident');
    }
  };

  const handleStatusChange = async (id: string, status: IncidentStatus) => {
    await apiFetch(`/incidents/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Emergency Dispatch Console</h1>
            <SimulatedTag label="SIMULATED INCIDENTS" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Coordinate field response teams across medical, fire, missing persons, and crowd surge events.
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black hover:bg-mono-light"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Incident
          </button>
        )}
      </div>

      {/* Filters */}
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
            placeholder="Search incident ID, title, or responding unit..."
            className="h-8 w-full rounded border border-mono-border bg-mono-black pl-8 pr-3 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-mono-border bg-mono-black px-3 text-xs text-mono-text outline-none focus:border-mono-grey"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="dispatched">Dispatched</option>
          <option value="on_site">On Site</option>
          <option value="contained">Contained</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {/* Structured Incident Table */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-4 py-2.5">Incident</th>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Zone / Location</th>
                <th className="px-4 py-2.5">Responding Unit</th>
                <th className="px-4 py-2.5">Reported</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border/60">
              {pagedIncidents.map((inc) => (
                <tr
                  key={inc.id}
                  onClick={() => setSelectedIncident(inc)}
                  className="cursor-pointer transition hover:bg-mono-elevated/50"
                >
                  <td className="px-4 py-3">
                    <div className="font-mono text-[10px] text-mono-muted">
                      {inc.id} • {inc.type.replace('_', ' ').toUpperCase()}
                    </div>
                    <div className="mt-0.5 font-medium text-mono-white">{inc.title}</div>
                  </td>
                  <td className="px-4 py-3">
                    <SeverityBadge severity={inc.severity} />
                  </td>
                  <td className="px-4 py-3">
                    <IncidentStatusBadge status={inc.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-mono-text">{inc.locationName}</div>
                    <div className="text-[11px] text-mono-muted">{inc.zoneName || inc.zoneId || 'N/A'}</div>
                  </td>
                  <td className="px-4 py-3 text-mono-grey">
                    <div>{inc.respondingUnit}</div>
                    <div className="text-[11px] text-mono-muted">{inc.assignedOfficer || 'Unassigned'}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-muted tabular-nums">
                    {new Date(inc.reportedAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/live-map?lat=${inc.latitude}&lng=${inc.longitude}`}
                        className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-mono-text hover:text-mono-white"
                      >
                        <Navigation className="mr-1 inline h-3 w-3" />
                        GIS
                      </Link>
                      {canUpdate && (
                        <select
                          value={inc.status}
                          onChange={(e) => handleStatusChange(inc.id, e.target.value as IncidentStatus)}
                          className="h-7 rounded border border-mono-border bg-mono-black px-2 text-[11px] text-mono-white outline-none focus:border-mono-grey"
                        >
                          <option value="open">Open</option>
                          <option value="dispatched">Dispatched</option>
                          <option value="on_site">On Site</option>
                          <option value="contained">Contained</option>
                          <option value="closed">Closed</option>
                        </select>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </div>

      {/* Incident Detail Drawer */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
          <div className="flex h-full w-full max-w-md flex-col border-l border-mono-border bg-mono-secondary p-5 shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <div>
                <div className="font-mono text-[10px] text-mono-muted">{selectedIncident.id}</div>
                <h2 className="text-sm font-semibold text-mono-white">Incident Detail Drawer</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncident(null)}
                className="rounded border border-mono-border p-1 text-mono-grey hover:text-mono-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={selectedIncident.severity} />
                <IncidentStatusBadge status={selectedIncident.status} />
                <SimulatedTag />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-mono-white">{selectedIncident.title}</h3>
                <p className="mt-2 leading-relaxed text-mono-text">{selectedIncident.description}</p>
              </div>

              <div className="space-y-2 rounded border border-mono-border bg-mono-card p-3">
                <div className="flex justify-between">
                  <span className="text-mono-muted">Location</span>
                  <span className="text-mono-white">{selectedIncident.locationName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Zone</span>
                  <span className="text-mono-white">{selectedIncident.zoneName || selectedIncident.zoneId || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Responding Unit</span>
                  <span className="text-mono-white">{selectedIncident.respondingUnit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Assigned Officer</span>
                  <span className="text-mono-white">{selectedIncident.assignedOfficer || 'Unassigned'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Coordinates</span>
                  <span className="font-mono text-mono-grey">
                    {selectedIncident.latitude.toFixed(4)}, {selectedIncident.longitude.toFixed(4)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mono-muted">Reported</span>
                  <span className="font-mono text-mono-grey">
                    {new Date(selectedIncident.reportedAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="space-y-2 border-t border-mono-border pt-4">
                <Link
                  href={`/live-map?lat=${selectedIncident.latitude}&lng=${selectedIncident.longitude}`}
                  className="flex h-9 w-full items-center justify-center gap-2 rounded border border-mono-border bg-mono-card text-mono-white hover:bg-mono-elevated"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Locate Incident on GIS Map
                </Link>

                {canUpdate && (
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-mono-grey">
                      Update Dispatch Status
                    </label>
                    <select
                      value={selectedIncident.status}
                      onChange={(e) =>
                        handleStatusChange(selectedIncident.id, e.target.value as IncidentStatus)
                      }
                      className="mt-1.5 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                    >
                      <option value="open">Open</option>
                      <option value="dispatched">Dispatched</option>
                      <option value="on_site">On Site</option>
                      <option value="contained">Contained</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="enterprise-card w-full max-w-lg rounded-md p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-mono-white">
                <Flame className="h-4 w-4 text-amber-400" />
                Log Demonstration Incident
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-mono-muted hover:text-mono-white">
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
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as AlertCategory })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  >
                    <option value="medical_emergency">Medical Emergency</option>
                    <option value="fire_incident">Fire Incident</option>
                    <option value="critical_density">Crowd Surge</option>
                    <option value="missing_person">Missing Person</option>
                    <option value="blocked_route">Blocked Route</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value as AlertSeverity })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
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
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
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
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Responding Unit</label>
                  <input
                    required
                    value={form.respondingUnit}
                    onChange={(e) => setForm({ ...form, respondingUnit: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Assigned Officer</label>
                  <input
                    value={form.assignedOfficer}
                    onChange={(e) => setForm({ ...form, assignedOfficer: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Description</label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded border border-mono-border bg-mono-black p-3 text-mono-white"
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
                  onClick={() => setModalOpen(false)}
                  className="h-8 rounded border border-mono-border px-3 text-mono-grey hover:text-mono-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 rounded bg-mono-white px-4 font-semibold text-mono-black hover:bg-mono-light"
                >
                  Dispatch Incident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
