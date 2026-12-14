'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpDown, Edit2, MapPin, Navigation, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { LocationStatusBadge, SimulatedTag, TablePagination } from '@/components/ui/Badges';
import { ImportantLocation, LocationCategory, LocationStatus, Zone } from '@/types';

const CATEGORIES: Array<{ value: LocationCategory; label: string }> = [
  { value: 'bus_stop', label: 'Bus Stops' },
  { value: 'hospital', label: 'Hospitals' },
  { value: 'guesthouse', label: 'Guesthouses' },
  { value: 'restaurant', label: 'Restaurants' },
  { value: 'hotel', label: 'Hotels' },
  { value: 'police_station', label: 'Police Stations' },
  { value: 'medical_camp', label: 'Medical Camps' },
  { value: 'fire_station', label: 'Fire Stations' },
  { value: 'ghat', label: 'Ghats' },
  { value: 'temple', label: 'Temples' },
  { value: 'parking', label: 'Parking Areas' },
  { value: 'toilet', label: 'Public Toilets' },
  { value: 'drinking_water', label: 'Drinking Water' },
  { value: 'gate', label: 'Entry / Exit Gates' },
  { value: 'control_room', label: 'Control Rooms' },
];

const QUICK_TABS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'bus_stop', label: 'Bus Stops' },
  { value: 'hospital', label: 'Hospitals' },
  { value: 'guesthouse', label: 'Guesthouses' },
  { value: 'restaurant', label: 'Restaurants' },
  { value: 'hotel', label: 'Hotels' },
  { value: 'police_station', label: 'Police' },
];

function LocationsInner() {
  const searchParams = useSearchParams();
  const initialCat = searchParams.get('category') || 'all';

  const { telemetryTick, hasPermission } = useCommand();
  const [locations, setLocations] = useState<ImportantLocation[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCat);
  const [zoneFilter, setZoneFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'category' | 'status'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ImportantLocation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    category: 'bus_stop' as LocationCategory,
    zoneId: 'Z-01',
    address: '',
    latitude: '20.0080',
    longitude: '73.7920',
    status: 'operational' as LocationStatus,
    contactInfo: '',
    capacity: '250',
  });

  useEffect(() => {
    const qCat = searchParams.get('category');
    if (qCat) {
      setCategoryFilter(qCat);
      setPage(1);
    }
  }, [searchParams]);

  const canWrite = hasPermission('locations:write');

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (zoneFilter !== 'all') params.set('zoneId', zoneFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (search.trim()) params.set('q', search.trim());

    const [locRes, zoneRes] = await Promise.all([
      apiFetch<{ locations: ImportantLocation[] }>(`/locations?${params.toString()}`),
      apiFetch<{ zones: Zone[] }>('/zones'),
    ]);
    setLocations(locRes.locations);
    setZones(zoneRes.zones);
  }, [categoryFilter, zoneFilter, statusFilter, search]);

  useEffect(() => {
    load();
  }, [load, telemetryTick]);

  const sortedLocations = useMemo(() => {
    return [...locations].sort((a, b) => {
      const av = String(a[sortBy]);
      const bv = String(b[sortBy]);
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [locations, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedLocations.length / pageSize));
  const pagedLocations = sortedLocations.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (col: 'name' | 'category' | 'status') => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
    setPage(1);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      category: categoryFilter !== 'all' ? (categoryFilter as LocationCategory) : 'bus_stop',
      zoneId: zones[0]?.id || 'Z-01',
      address: '',
      latitude: '20.0080',
      longitude: '73.7920',
      status: 'operational',
      contactInfo: '',
      capacity: '250',
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (loc: ImportantLocation) => {
    setEditing(loc);
    setForm({
      name: loc.name,
      category: loc.category,
      zoneId: loc.zoneId || 'Z-01',
      address: loc.address,
      latitude: String(loc.latitude),
      longitude: String(loc.longitude),
      status: loc.status,
      contactInfo: loc.contactInfo || '',
      capacity: loc.capacity !== null ? String(loc.capacity) : '',
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        zoneId: form.zoneId || null,
        address: form.address.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        status: form.status,
        contactInfo: form.contactInfo.trim() || null,
        capacity: form.capacity ? Number(form.capacity) : null,
      };
      if (editing) {
        await apiFetch(`/locations/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/locations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save facility');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this demonstration facility from the directory?')) return;
    await apiFetch(`/locations/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Facility & Infrastructure Directory</h1>
            <SimulatedTag label="DEMONSTRATION MARKERS" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Manage bus stops, hospitals, guesthouses, restaurants, hotels, police stations, ghats, and sector utilities.
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black hover:bg-mono-light"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Facility
          </button>
        )}
      </div>

      {/* Quick Monochrome Category Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => {
              setCategoryFilter(t.value);
              setPage(1);
            }}
            className={`h-7 rounded border px-2.5 font-mono text-[11px] transition ${
              categoryFilter === t.value
                ? 'border-mono-white bg-mono-white font-semibold text-mono-black'
                : 'border-mono-border bg-mono-card text-mono-grey hover:text-mono-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters Bar */}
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
            placeholder="Search facility name or address..."
            className="h-8 w-full rounded border border-mono-border bg-mono-black pl-8 pr-3 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-mono-border bg-mono-black px-3 text-xs text-mono-text outline-none focus:border-mono-grey"
        >
          <option value="all">All Categories (15)</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <select
          value={zoneFilter}
          onChange={(e) => {
            setZoneFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 rounded border border-mono-border bg-mono-black px-3 text-xs text-mono-text outline-none focus:border-mono-grey"
        >
          <option value="all">All Zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.code} — {z.name}
            </option>
          ))}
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
          <option value="operational">Operational</option>
          <option value="limited">Limited</option>
          <option value="congested">Congested</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {/* Directory Table */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Facility / Location <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('category')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Category <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Zone</th>
                <th className="px-4 py-2.5">Coordinates</th>
                <th className="px-4 py-2.5">
                  <button type="button" onClick={() => toggleSort('status')} className="inline-flex items-center gap-1 hover:text-mono-white">
                    Status <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5">Contact (Demo)</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border/60">
              {pagedLocations.map((loc) => (
                <tr key={loc.id} className="hover:bg-mono-elevated/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 font-medium text-mono-white">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-mono-grey" />
                      {loc.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-mono-muted">{loc.address}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] uppercase text-mono-text">
                    {loc.category.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-mono-grey">{loc.zoneName || loc.zoneId || '—'}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-mono-muted tabular-nums">
                    {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                  </td>
                  <td className="px-4 py-3">
                    <LocationStatusBadge status={loc.status} />
                  </td>
                  <td className="px-4 py-3 text-[11px] text-mono-muted">
                    {loc.contactInfo || 'Not specified'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/live-map?lat=${loc.latitude}&lng=${loc.longitude}`}
                        className="rounded border border-mono-border bg-mono-secondary px-2 py-1 font-mono text-[10px] text-mono-text hover:border-mono-grey hover:text-mono-white"
                      >
                        <Navigation className="mr-1 inline h-3 w-3" />
                        Map
                      </Link>
                      {canWrite && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(loc)}
                            className="rounded border border-mono-border bg-mono-secondary p-1 text-mono-grey hover:text-mono-white"
                            title="Edit"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(loc.id)}
                            className="rounded border border-mono-border bg-mono-secondary p-1 text-mono-grey hover:border-red-500/50 hover:text-red-400"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {pagedLocations.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-mono-muted">
                    No facilities match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalItems={sortedLocations.length}
          onPageChange={setPage}
        />
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="enterprise-card w-full max-w-lg rounded-md p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <h2 className="text-sm font-semibold text-mono-white">
                {editing ? 'Edit Facility Marker' : 'Add Facility Marker'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-mono-muted hover:text-mono-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as LocationCategory })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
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
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Address</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Latitude</label>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    min="19.5"
                    max="20.5"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Longitude</label>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    min="73.2"
                    max="74.2"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as LocationStatus })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  >
                    <option value="operational">Operational</option>
                    <option value="limited">Limited</option>
                    <option value="congested">Congested</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Contact Info (Demo)</label>
                  <input
                    value={form.contactInfo}
                    onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Capacity</label>
                  <input
                    type="number"
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white outline-none focus:border-mono-grey"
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
                  {editing ? 'Save Changes' : 'Create Facility'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LocationsPage() {
  return (
    <Suspense fallback={<div className="enterprise-card h-64 animate-pulse rounded-md" />}>
      <LocationsInner />
    </Suspense>
  );
}
