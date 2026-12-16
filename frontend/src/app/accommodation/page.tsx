'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { BedDouble, MapPin, Navigation, ShieldAlert, X } from 'lucide-react';
import { apiFetch, haversineDistanceKmClient } from '@/services/api';
import { LocationStatusBadge, SimulatedTag } from '@/components/ui/Badges';
import type { FacilityItem, Zone } from '@/types';

export default function AccommodationPage() {
  const [items, setItems] = useState<FacilityItem[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [catFilter, setCatFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [radiusKm, setRadiusKm] = useState<string>('all');
  const [detail, setDetail] = useState<(FacilityItem & { distKm: number }) | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=hotel'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=guesthouse'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=lodge_dharamshala'),
      apiFetch<{ zones: Zone[] }>('/zones'),
    ])
      .then(([h, g, l, z]) => {
        setItems([...(h.facilities || []), ...(g.facilities || []), ...(l.facilities || [])]);
        setZones(z.zones || []);
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    return items
      .map((f) => ({
        ...f,
        distKm: haversineDistanceKmClient(20.0085, 73.7921, f.latitude, f.longitude),
        priceTier: String(f.meta?.priceTier || 'unverified'),
      }))
      .filter((f) => {
        if (catFilter !== 'all' && f.category !== catFilter) return false;
        if (tierFilter !== 'all' && f.priceTier.toLowerCase() !== tierFilter) return false;
        if (zoneFilter !== 'all' && f.zoneId !== zoneFilter) return false;
        if (radiusKm !== 'all' && f.distKm > Number(radiusKm)) return false;
        return true;
      })
      .sort((a, b) => a.distKm - b.distKm);
  }, [items, catFilter, tierFilter, zoneFilter, radiusKm]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BedDouble className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">Pilgrim Accommodation & Dharamshala Directory</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Hotels, Guesthouses, Lodges & Dharamshalas · Verified-only tariff policy (synthetic pricing & fake ratings disabled)
          </p>
        </div>
      </div>

      {/* Policy Notice */}
      <div className="enterprise-card flex items-center gap-2.5 rounded-md border-amber-500/40 px-3.5 py-2.5 text-xs text-amber-400">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        Tariffs, room vacancies, and booking links appear only when verified from official municipal or hotel registries.
      </div>

      {/* Filters */}
      <div className="enterprise-card grid grid-cols-1 gap-2.5 rounded-md p-3 sm:grid-cols-4">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
        >
          <option value="all">All Stay Categories</option>
          <option value="hotel">Hotels</option>
          <option value="guesthouse">Guesthouses</option>
          <option value="lodge_dharamshala">Lodges & Dharamshalas</option>
        </select>

        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
        >
          <option value="all">All Price Tiers</option>
          <option value="budget">Budget / Charitable</option>
          <option value="mid">Mid Tier</option>
          <option value="premium">Standard / Premium</option>
        </select>

        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
        >
          <option value="all">All Mela Zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.code} · {z.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded border border-mono-border bg-mono-surface p-0.5">
          {(['all', '2', '5', '15'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRadiusKm(r)}
              className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                radiusKm === r ? 'bg-mono-white text-mono-black' : 'text-mono-grey hover:text-mono-white'
              }`}
            >
              {r === 'all' ? 'Any Dist' : `≤ ${r} km`}
            </button>
          ))}
        </div>
      </div>

      {/* Stay Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((f) => (
          <div key={f.id} className="enterprise-card flex flex-col justify-between rounded-md p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded border border-mono-border px-1.5 py-0.5 font-mono text-[10px] uppercase text-mono-grey">
                  {f.category.replace('_', ' ')}
                </span>
                <LocationStatusBadge status={f.status} />
              </div>
              <h3 className="mt-2 text-sm font-semibold text-mono-white">{f.name}</h3>
              <p className="mt-1 flex items-start gap-1 text-xs text-mono-grey">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {f.address}
              </p>
              <div className="mt-3 space-y-1 border-t border-mono-border pt-2 font-mono text-[11px] text-mono-grey">
                <div>Official Tariff: Pending verified municipal listing</div>
                <div>Distance from Core: {f.distKm} km</div>
                <div className="text-[10px] text-amber-400">{f.verificationStatus}</div>
              </div>
            </div>

            <div className="mt-3 flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDetail(f)}
                className="flex-1 rounded border border-mono-border px-2.5 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
              >
                Inspect Details
              </button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1.5 text-xs font-medium text-mono-black"
              >
                <Navigation className="h-3 w-3" /> Map
              </a>
            </div>
          </div>
        ))}
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="enterprise-card w-full max-w-md rounded-md p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase text-mono-grey">{detail.category.replace('_', ' ')}</div>
                <h3 className="mt-0.5 text-base font-semibold text-mono-white">{detail.name}</h3>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="rounded p-1 text-mono-grey hover:text-mono-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs text-mono-grey">
              <p>{detail.address}</p>
              <p className="font-mono">Coordinates: {detail.latitude.toFixed(5)}, {detail.longitude.toFixed(5)} ({detail.distKm} km)</p>
              <p className="font-mono">Hours: {detail.hours || 'Check-in policy pending verification'}</p>
              <p className="font-mono">Contact: {detail.contact || 'Pending official verification'}</p>
              <p className="rounded border border-mono-border bg-mono-surface p-2 text-[11px] text-amber-400">
                Tariff & direct booking links are withheld until verified by Accommodation Admin.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
