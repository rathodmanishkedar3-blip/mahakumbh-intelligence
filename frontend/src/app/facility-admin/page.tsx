'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Globe,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, getApiBase, getStoredToken } from '@/services/api';
import facilitiesSeed from '@/data/facilities16.json';
import { SimulatedTag } from '@/components/ui/Badges';
import type { FacilityCategory16, FacilityItem, ProviderAdapter } from '@/types';

const SAMPLE_CSV = `name,category,latitude,longitude,address,status,hours
Godavari Seva Drinking Point (CSV Sample),drinking_water,20.0079,73.7931,East Ghat Steps Nashik,operational,24x7
Panchavati Pilgrim Medical Kiosk (CSV Sample),emergency_medical_centre,20.0108,73.7982,Kalaram North Lane,operational,24x7`;

export default function FacilityAdminPage() {
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [adapters, setAdapters] = useState<ProviderAdapter[]>([]);
  const [catFilter, setCatFilter] = useState('all');
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [osmLoading, setOsmLoading] = useState(false);

  const [newFac, setNewFac] = useState({
    name: '',
    category: 'drinking_water' as FacilityCategory16,
    address: '',
    latitude: '20.0085',
    longitude: '73.7921',
    hours: '24x7',
  });

  const loadData = () => {
    Promise.all([
      apiFetch<{ facilities: FacilityItem[] }>(`/facilities?category=${catFilter}`),
      apiFetch<{ adapters: ProviderAdapter[] }>('/facilities/adapters'),
    ])
      .then(([fRes, aRes]) => {
        setFacilities(fRes.facilities || []);
        setAdapters(aRes.adapters || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [catFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await apiFetch('/facilities', {
        method: 'POST',
        body: JSON.stringify({
          ...newFac,
          latitude: Number(newFac.latitude),
          longitude: Number(newFac.longitude),
        }),
      });
      setNewFac({ name: '', category: 'drinking_water', address: '', latitude: '20.0085', longitude: '73.7921', hours: '24x7' });
      setStatusMsg('Facility created across 16-category directory.');
      loadData();
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to create facility');
    }
  };

  const verifyFacility = async (id: string) => {
    await apiFetch(`/facilities/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
    }).catch(() => {});
    setStatusMsg(`Marked ${id} as VERIFIED.`);
    loadData();
  };

  const deleteFacility = async (id: string) => {
    await apiFetch(`/facilities/${id}`, { method: 'DELETE' }).catch(() => {});
    setStatusMsg(`Deleted ${id}.`);
    loadData();
  };

  const importCsv = async () => {
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ imported: number; skipped: number }>('/facilities/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      });
      setStatusMsg(`CSV Bulk Import finished: ${res.imported} imported, ${res.skipped} duplicate/invalid skipped.`);
      loadData();
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const exportCsv = async () => {
    const token = getStoredToken();
    const res = await fetch(`${getApiBase()}/facilities/export-csv?category=${catFilter}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kumbh360-facilities-${catFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const triggerOsmSync = async () => {
    setOsmLoading(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ source: string; fetched: number; added: number; note?: string }>('/facilities/osm-sync', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setStatusMsg(
        res.note
          ? `${res.source}: ${res.note}`
          : `OSM Overpass sync (${res.source}): inspected ${res.fetched} POIs, added ${res.added} non-duplicate facilities.`,
      );
      loadData();
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'OSM Overpass sync failed');
    } finally {
      setOsmLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">Facility Administration, CSV & Overpass Engine</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            16-category CRUD governance, provenance approvals, RFC-4180 CSV bulk import (30m dedup), OSM Overpass sync & 6 provider adapters
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
          >
            <Download className="h-3.5 w-3.5" /> Export Filtered CSV
          </button>
          <button
            type="button"
            disabled={osmLoading}
            onClick={triggerOsmSync}
            className="inline-flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${osmLoading ? 'animate-spin' : ''}`} />
            {osmLoading ? 'Syncing OSM Overpass...' : 'Live OSM Overpass Sync'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-400">
          {statusMsg}
        </div>
      )}

      {/* Create + Bulk CSV */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form onSubmit={handleCreate} className="enterprise-card space-y-2.5 rounded-md p-4 lg:col-span-6">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-mono-white">
            <Plus className="h-3.5 w-3.5" /> Add Facility (Any of 16 Categories)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              required
              placeholder="Facility Name"
              value={newFac.name}
              onChange={(e) => setNewFac({ ...newFac, name: e.target.value })}
              className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white sm:col-span-2"
            />
            <select
              value={newFac.category}
              onChange={(e) => setNewFac({ ...newFac, category: e.target.value as FacilityCategory16 })}
              className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
            >
              {facilitiesSeed.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              placeholder="Operating Hours"
              value={newFac.hours}
              onChange={(e) => setNewFac({ ...newFac, hours: e.target.value })}
              className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
            />
            <input
              required
              placeholder="Street / Landmark Address"
              value={newFac.address}
              onChange={(e) => setNewFac({ ...newFac, address: e.target.value })}
              className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white sm:col-span-2"
            />
            <input
              required
              type="number"
              step="0.0001"
              value={newFac.latitude}
              onChange={(e) => setNewFac({ ...newFac, latitude: e.target.value })}
              className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
            />
            <input
              required
              type="number"
              step="0.0001"
              value={newFac.longitude}
              onChange={(e) => setNewFac({ ...newFac, longitude: e.target.value })}
              className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
            />
          </div>
          <button type="submit" className="rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black">
            Register Facility
          </button>
        </form>

        <div className="enterprise-card space-y-2.5 rounded-md p-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-mono-white">
              <Upload className="h-3.5 w-3.5" /> RFC-4180 CSV Bulk Importer (30m Dedup)
            </span>
          </div>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded border border-mono-border bg-mono-surface p-2 font-mono text-[11px] text-mono-white"
          />
          <button
            type="button"
            onClick={importCsv}
            className="inline-flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black"
          >
            <Upload className="h-3.5 w-3.5" /> Run Bulk CSV Import
          </button>
        </div>
      </div>

      {/* 6 Provider Adapters Status */}
      <div className="enterprise-card rounded-md p-4">
        <div className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-mono-white">
          <Globe className="h-3.5 w-3.5" /> 6 Pluggable External Provider Adapters
        </div>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {adapters.map((a) => (
            <div key={a.id} className="rounded border border-mono-border bg-mono-surface p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-mono-white">{a.name}</span>
                <span className="font-mono text-[10px] uppercase text-emerald-400">{a.status}</span>
              </div>
              <div className="mt-1 font-mono text-[10px] text-mono-grey">
                {a.domain} · {a.mode}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Admin Moderation Table */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="flex items-center justify-between border-b border-mono-border px-4 py-2.5">
          <span className="font-mono text-xs font-semibold uppercase text-mono-white">
            Directory Moderation Queue ({facilities.length})
          </span>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded border border-mono-border bg-mono-surface px-2 py-1 text-xs text-mono-white"
          >
            <option value="all">All 16 Categories</option>
            {facilitiesSeed.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="max-h-[420px] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-surface font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Verification</th>
                <th className="px-3 py-2">Provenance</th>
                <th className="px-3 py-2 text-right">Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border">
              {facilities.slice(0, 25).map((f) => (
                <tr key={f.id} className="hover:bg-mono-surface/60">
                  <td className="px-3 py-2 font-medium text-mono-white">{f.name}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-mono-grey">{f.category}</td>
                  <td className="px-3 py-2 font-mono text-[10px] text-amber-400">{f.verificationStatus}</td>
                  <td className="px-3 py-2 font-mono text-[10px] text-mono-grey">{f.provenance}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => verifyFacility(f.id)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/40 px-2 py-1 text-[10px] text-emerald-400 hover:bg-emerald-500/10"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFacility(f.id)}
                        className="inline-flex items-center gap-1 rounded border border-red-500/40 px-2 py-1 text-[10px] text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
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
