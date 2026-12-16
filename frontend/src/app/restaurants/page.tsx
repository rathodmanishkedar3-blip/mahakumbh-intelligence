'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Navigation, Search, Utensils } from 'lucide-react';
import { apiFetch, haversineDistanceKmClient } from '@/services/api';
import { LocationStatusBadge, SimulatedTag } from '@/components/ui/Badges';
import type { FacilityItem } from '@/types';

export default function RestaurantsPage() {
  const [items, setItems] = useState<FacilityItem[]>([]);
  const [search, setSearch] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | 'Pure Veg' | 'Veg & Non-Veg'>('all');
  const [quickFilter, setQuickFilter] = useState<'all' | 'budget' | 'family' | 'near_ghat'>('all');

  useEffect(() => {
    apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=restaurant')
      .then((res) => setItems(res.facilities || []))
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .map((f) => ({
        ...f,
        distKm: haversineDistanceKmClient(20.0085, 73.7921, f.latitude, f.longitude),
        dietary: String(f.meta?.dietary || 'Pure Veg'),
        cuisine: String(f.meta?.cuisine || 'Maharashtrian & North Indian'),
        budgetFriendly: Boolean(f.meta?.budget ?? true),
        familySeating: Boolean(f.meta?.family ?? true),
      }))
      .filter((f) => {
        if (dietFilter !== 'all' && f.dietary !== dietFilter) return false;
        if (quickFilter === 'budget' && !f.budgetFriendly) return false;
        if (quickFilter === 'family' && !f.familySeating) return false;
        if (quickFilter === 'near_ghat' && f.distKm > 2.5) return false;
        if (q && !`${f.name} ${f.cuisine} ${f.address}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.distKm - b.distKm);
  }, [items, search, dietFilter, quickFilter]);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <Utensils className="h-5 w-5 text-mono-white" />
          <h1 className="text-lg font-semibold text-mono-white">Pilgrim Dining & Bhojanalaya Directory</h1>
          <SimulatedTag />
        </div>
        <p className="mt-0.5 text-xs text-mono-grey">
          Annakshetras, Bhojanalayas & municipal dining zones with Pure Veg dietary classification & Ghat proximity filters
        </p>
      </div>

      <div className="enterprise-card flex flex-wrap items-center gap-3 rounded-md p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mono-grey" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dining hall, cuisine, or sector..."
            className="w-full rounded border border-mono-border bg-mono-surface py-1.5 pl-8 pr-3 text-xs text-mono-white focus:border-mono-white focus:outline-none"
          />
        </div>

        <div className="flex gap-1">
          {(['all', 'Pure Veg', 'Veg & Non-Veg'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDietFilter(d)}
              className={`rounded border px-2.5 py-1.5 text-xs ${
                dietFilter === d
                  ? 'border-mono-white bg-mono-white text-mono-black font-medium'
                  : 'border-mono-border bg-mono-surface text-mono-grey hover:text-mono-white'
              }`}
            >
              {d === 'all' ? 'All Dietary' : d}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'budget', label: 'Budget' },
              { id: 'family', label: 'Family' },
              { id: 'near_ghat', label: 'Near Ghat (≤2.5km)' },
            ] as const
          ).map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setQuickFilter(q.id)}
              className={`rounded border px-2.5 py-1.5 text-xs ${
                quickFilter === q.id
                  ? 'border-mono-white bg-mono-white text-mono-black font-medium'
                  : 'border-mono-border bg-mono-surface text-mono-grey hover:text-mono-white'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((f) => (
          <div key={f.id} className="enterprise-card flex flex-col justify-between rounded-md p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                    f.dietary === 'Pure Veg'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                  }`}
                >
                  {f.dietary}
                </span>
                <LocationStatusBadge status={f.status} />
              </div>
              <h3 className="mt-2 text-sm font-semibold text-mono-white">{f.name}</h3>
              <p className="mt-0.5 font-mono text-[11px] text-mono-secondary">{f.cuisine}</p>
              <p className="mt-1.5 flex items-start gap-1 text-xs text-mono-grey">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {f.address}
              </p>
              <div className="mt-3 space-y-1 border-t border-mono-border pt-2 font-mono text-[11px] text-mono-grey">
                <div>Hours: {f.hours || '06:00 – 22:30 (Demo)'}</div>
                <div>Distance from Ramkund: {f.distKm} km</div>
              </div>
            </div>
            <div className="mt-3 pt-2 text-right">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black"
              >
                <Navigation className="h-3 w-3" /> Directions
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
