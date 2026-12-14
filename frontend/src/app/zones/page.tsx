'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpDown, Edit2, Layers, Navigation, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { DensityBadge, SimulatedTag, TablePagination } from '@/components/ui/Badges';
import { Zone } from '@/types';

export default function ZonesPage() {
  const { telemetryTick, hasPermission } = useCommand();
  const [zones, setZones] = useState<Zone[]>([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'code' | 'occupancyPct' | 'capacity'>('code');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Zone | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    sector: 'Nashik Core',
    description: '',
    capacity: '150000',
    currentPopulation: '60000',
    responsibleDepartment: '',
    centroidLat: '20.0050',
    centroidLng: '73.7920',
  });

  const canWrite = hasPermission('zones:write');

  const load = useCallback(async () => {
    const res = await apiFetch<{ zones: Zone[] }>('/zones');
    setZones(res.zones);
  }, []);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const filteredSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = zones.filter(
      (z) =>
        !q ||
        z.code.toLowerCase().includes(q) ||
        z.name.toLowerCase().includes(q) ||
        z.sector.toLowerCase().includes(q),
    );
    return [...list].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortAsc ? av - bv : bv - av;
      }
      return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [zones, search, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / pageSize));
  const pagedZones = filteredSorted.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (col: 'code' | 'occupancyPct' | 'capacity') => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(col === 'code');
    }
    setPage(1);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: `Z-0${zones.length + 1}`,
      name: '',
      sector: 'Nashik Core',
      description: '',
      capacity: '150000',
      currentPopulation: '55000',
      responsibleDepartment: 'Nashik Mela Sector Command',
      centroidLat: '20.0050',
      centroidLng: '73.7920',
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (z: Zone) => {
    setEditing(z);
    setForm({
      code: z.code,
      name: z.name,
      sector: z.sector,
      description: z.description,
      capacity: String(z.capacity),
      currentPopulation: String(z.currentPopulation),
      responsibleDepartment: z.responsibleDepartment,
      centroidLat: String(z.centroidLat),
      centroidLng: String(z.centroidLng),
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        sector: form.sector.trim(),
        description: form.description.trim(),
        capacity: Number(form.capacity),
        currentPopulation: Number(form.currentPopulation),
        responsibleDepartment: form.responsibleDepartment.trim(),
        centroidLat: Number(form.centroidLat),
        centroidLng: Number(form.centroidLng),
      };
      if (editing) {
        await apiFetch(`/zones/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/zones', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save zone');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(`Delete demonstration zone ${id}?`)) return;
    await apiFetch(`/zones/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Administrative Zone Management</h1>
            <SimulatedTag label="DEMONSTRATION POLYGONS" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Manage Mela operational sectors, holding capacities, responsible departments, and GIS coordinates.
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black hover:bg-mono-light"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Zone
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="enterprise-card flex items-center justify-between gap-3 rounded-md p-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mono-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search zone code, name, or sector..."
            className="h-8 w-full rounded border border-mono-border bg-mono-black pl-8 pr-3 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
          />
        </div>
      </div>

      {/* Enterprise Zones Table */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('code')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Zone <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Department</th>
                <th className="px-4 py-2.5">Est. Pop (Sim)</th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('capacity')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Capacity <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('occupancyPct')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Occupancy <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Facilities</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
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
                  <td className="px-4 py-3 text-mono-text">{z.responsibleDepartment}</td>
                  <td className="px-4 py-3 font-mono text-mono-white tabular-nums">
                    {z.currentPopulation.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-grey tabular-nums">
                    {z.capacity.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-mono-white tabular-nums">
                    {z.occupancyPct}%
                  </td>
                  <td className="px-4 py-3">
                    <DensityBadge level={z.densityStatus} />
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-grey">
                    {z.locationCount ?? 0} linked
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/live-map?lat=${z.centroidLat}&lng=${z.centroidLng}`}
                        className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-mono-text hover:text-mono-white"
                      >
                        <Navigation className="mr-1 inline h-3 w-3" />
                        Map
                      </Link>
                      {canWrite && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(z)}
                            className="rounded border border-mono-border bg-mono-secondary p-1 text-mono-grey hover:text-mono-white"
                            title="Edit zone"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(z.id)}
                            className="rounded border border-mono-border bg-mono-secondary p-1 text-mono-grey hover:border-red-500/50 hover:text-red-400"
                            title="Delete zone"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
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
          totalItems={filteredSorted.length}
          onPageChange={setPage}
        />
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="enterprise-card w-full max-w-lg rounded-md p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-mono-white">
                <Layers className="h-4 w-4 text-mono-grey" />
                {editing ? `Edit Zone ${editing.code}` : 'Create Demonstration Zone'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-mono-muted hover:text-mono-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Zone Code</label>
                  <input
                    required
                    disabled={Boolean(editing)}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white disabled:opacity-60"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Sector</label>
                  <input
                    required
                    value={form.sector}
                    onChange={(e) => setForm({ ...form, sector: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Zone Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Description</label>
                <input
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Capacity</label>
                  <input
                    required
                    type="number"
                    min="500"
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Simulated Pop.</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={form.currentPopulation}
                    onChange={(e) => setForm({ ...form, currentPopulation: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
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
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Centroid Lat</label>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    value={form.centroidLat}
                    onChange={(e) => setForm({ ...form, centroidLat: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Centroid Lng</label>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    value={form.centroidLng}
                    onChange={(e) => setForm({ ...form, centroidLng: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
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
                  {editing ? 'Update Zone' : 'Create Zone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
