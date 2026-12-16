'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Building2, MapPin, Navigation, Search } from 'lucide-react';
import { apiFetch } from '@/services/api';
import facilitiesSeed from '@/data/facilities16.json';
import { CommandMap } from '@/components/gis/CommandMap';
import { LocationStatusBadge, SimulatedTag, TablePagination } from '@/components/ui/Badges';
import type { FacilityItem } from '@/types';

export default function FacilityDirectoryPage() {
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [focused, setFocused] = useState<FacilityItem | null>(null);
  const pageSize = 10;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const c = sp.get('category');
      if (c) setCategory(c);
    }
    apiFetch<{ facilities: FacilityItem[] }>('/facilities')
      .then((res) => setFacilities(res.facilities || []))
      .catch(() => {});
  }, []);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const f of facilities) map[f.category] = (map[f.category] || 0) + 1;
    return map;
  }, [facilities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facilities.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (verificationFilter !== 'all' && f.verificationStatus !== verificationFilter) return false;
      if (q && !`${f.name} ${f.address} ${f.category} ${f.zoneName || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [facilities, category, verificationFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">16-Category Pilgrim & Mela Facility Directory</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Complete infrastructure catalog across transport, medical trauma, stays, dining, security & pilgrim utilities
          </p>
        </div>
      </div>

      {/* 16-Category Interactive Matrix */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <button
          type="button"
          onClick={() => {
            setCategory('all');
            setPage(1);
          }}
          className={`rounded-md border p-2.5 text-left transition-colors ${
            category === 'all'
              ? 'border-mono-white bg-mono-white text-mono-black'
              : 'enterprise-card text-mono-grey hover:text-mono-white'
          }`}
        >
          <div className="font-mono text-[10px] uppercase">ALL 16</div>
          <div className="mt-0.5 text-base font-semibold">{facilities.length}</div>
        </button>
        {facilitiesSeed.categories.map((c) => {
          const active = category === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.id);
                setPage(1);
              }}
              className={`rounded-md border p-2.5 text-left transition-colors ${
                active
                  ? 'border-mono-white bg-mono-white text-mono-black'
                  : 'enterprise-card text-mono-grey hover:text-mono-white'
              }`}
            >
              <div className="truncate text-[11px] font-medium">{c.label}</div>
              <div className="mt-0.5 font-mono text-sm font-semibold">{countsByCategory[c.id] || 0}</div>
            </button>
          );
        })}
      </div>

      {/* Search & Verification Filters */}
      <div className="enterprise-card flex flex-wrap items-center gap-3 rounded-md p-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mono-grey" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter facility name, street, or sector..."
            className="w-full rounded border border-mono-border bg-mono-surface py-1.5 pl-8 pr-3 text-xs text-mono-white focus:border-mono-white focus:outline-none"
          />
        </div>
        <select
          value={verificationFilter}
          onChange={(e) => {
            setVerificationFilter(e.target.value);
            setPage(1);
          }}
          className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
        >
          <option value="all">All Provenance</option>
          <option value="VERIFIED">Verified</option>
          <option value="DEMONSTRATION_ONLY">Demonstration Only</option>
          <option value="OSM_OVERPASS_SYNCED">OSM Overpass Synced</option>
          <option value="PENDING_VERIFICATION">Pending Verification</option>
        </select>
      </div>

      {focused && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-mono-white">
            <span>Map Focus: {focused.name}</span>
            <button type="button" onClick={() => setFocused(null)} className="underline text-mono-grey hover:text-mono-white">
              Close Map Preview
            </button>
          </div>
          <CommandMap heightClass="h-[340px]" focusLat={focused.latitude} focusLng={focused.longitude} focusZoom={16} />
        </div>
      )}

      {/* Paginated Directory Table */}
      <div className="enterprise-card overflow-hidden rounded-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mono-border bg-mono-surface font-mono text-[10px] uppercase text-mono-grey">
              <tr>
                <th className="px-3.5 py-2.5">Facility</th>
                <th className="px-3.5 py-2.5">Category</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">Provenance</th>
                <th className="px-3.5 py-2.5">Contact & Hours</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mono-border">
              {paged.map((f) => (
                <tr key={f.id} className="hover:bg-mono-surface/60">
                  <td className="px-3.5 py-2.5">
                    <div className="font-medium text-mono-white">{f.name}</div>
                    <div className="text-[11px] text-mono-grey">{f.address}</div>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-mono-secondary">
                    {f.category.replace(/_/g, ' ')}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <LocationStatusBadge status={f.status} />
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="rounded border border-mono-border px-1.5 py-0.5 font-mono text-[10px] text-amber-400">
                      {f.verificationStatus}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-mono-grey">
                    <div>{f.contact || 'Pending official verification'}</div>
                    <div>{f.hours || 'Hours pending verification'}</div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFocused(f)}
                        className="inline-flex items-center gap-1 rounded border border-mono-border px-2 py-1 text-[11px] text-mono-white hover:bg-mono-elevated"
                      >
                        <MapPin className="h-3 w-3" /> Map
                      </button>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-mono-white px-2 py-1 text-[11px] font-medium text-mono-black"
                      >
                        <Navigation className="h-3 w-3" /> Go
                      </a>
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
    </div>
  );
}
