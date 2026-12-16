'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Activity, HeartPulse, MapPin, Navigation, PhoneCall } from 'lucide-react';
import { apiFetch, haversineDistanceKmClient } from '@/services/api';
import { LocationStatusBadge, SimulatedTag } from '@/components/ui/Badges';
import type { FacilityItem } from '@/types';

const MEDICAL_FILTERS = [
  'All',
  'Emergency',
  'General',
  'Government',
  'Private',
  'Medical Camps',
  'Ambulance Points',
] as const;

export default function MedicalPage() {
  const [items, setItems] = useState<FacilityItem[]>([]);
  const [filter, setFilter] = useState<(typeof MEDICAL_FILTERS)[number]>('All');

  useEffect(() => {
    Promise.all([
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=hospital'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=emergency_medical_centre'),
    ])
      .then(([h, em]) => setItems([...(h.facilities || []), ...(em.facilities || [])]))
      .catch(() => {});
  }, []);

  const enriched = useMemo(() => {
    return items
      .map((f) => ({
        ...f,
        distKm: haversineDistanceKmClient(20.0085, 73.7921, f.latitude, f.longitude),
        medType: String(f.meta?.medicalType || ''),
        emergencyReady: Boolean(f.meta?.emergencyReady),
        ambulanceStaged: Boolean(f.meta?.ambulanceStaged),
      }))
      .sort((a, b) => a.distKm - b.distKm);
  }, [items]);

  const filtered = useMemo(() => {
    return enriched.filter((f) => {
      if (filter === 'All') return true;
      if (filter === 'Emergency') return f.emergencyReady || f.category === 'emergency_medical_centre';
      if (filter === 'General') return f.category === 'hospital';
      if (filter === 'Government') return f.medType.toLowerCase() === 'government';
      if (filter === 'Private') return f.medType.toLowerCase() === 'private';
      if (filter === 'Medical Camps') return f.category === 'emergency_medical_centre';
      if (filter === 'Ambulance Points') return f.ambulanceStaged;
      return true;
    });
  }, [enriched, filter]);

  const nearestEmergency = enriched.filter((f) => f.emergencyReady || f.category === 'emergency_medical_centre').slice(0, 3);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <HeartPulse className="h-5 w-5 text-red-400" />
            <h1 className="text-lg font-semibold text-mono-white">Hospitals & Emergency Medical Command</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Verified National 108 / 112 helplines, sector hospitals & field trauma camps · Live bed counts remain unfabricated pending HMIS feed
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="tel:108"
            className="inline-flex items-center gap-1.5 rounded bg-red-600 px-3 py-1.5 font-mono text-xs font-semibold text-white hover:bg-red-700"
          >
            <PhoneCall className="h-3.5 w-3.5" /> Dial 108 Ambulance
          </a>
          <a
            href="tel:112"
            className="inline-flex items-center gap-1.5 rounded border border-red-500/50 bg-red-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-red-400"
          >
            Emergency 112
          </a>
        </div>
      </div>

      {/* Nearest Emergency Care Strip */}
      <div className="enterprise-card rounded-md p-3.5">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-red-400">
          <Activity className="h-3.5 w-3.5" /> Nearest Emergency & Trauma Care (From Ramkund Core)
        </div>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {nearestEmergency.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded border border-mono-border bg-mono-surface p-2.5">
              <div>
                <div className="text-xs font-semibold text-mono-white">{f.name}</div>
                <div className="font-mono text-[10px] text-mono-grey">
                  {f.distKm} km · {f.hours || '24x7'}
                </div>
              </div>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="rounded bg-mono-white px-2.5 py-1 text-[11px] font-medium text-mono-black"
              >
                Route
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* 6 Specialized Filters */}
      <div className="flex flex-wrap gap-1.5">
        {MEDICAL_FILTERS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setFilter(tag)}
            className={`rounded border px-3 py-1.5 text-xs transition-colors ${
              filter === tag
                ? 'border-mono-white bg-mono-white text-mono-black font-medium'
                : 'enterprise-card text-mono-grey hover:text-mono-white'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((f) => (
          <div key={f.id} className="enterprise-card flex flex-col justify-between rounded-md p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-mono-grey">
                  {f.category === 'emergency_medical_centre' ? 'Emergency Medical Camp' : `${f.medType || 'General'} Hospital`}
                </span>
                <LocationStatusBadge status={f.status} />
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-mono-white">{f.name}</h3>
              <p className="mt-1 flex items-start gap-1 text-xs text-mono-grey">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {f.address}
              </p>
              <div className="mt-3 space-y-1 border-t border-mono-border pt-2.5 font-mono text-[11px] text-mono-secondary">
                <div>Helpline / Contact: {f.contact || '108 / 112 (Direct unit contact pending verification)'}</div>
                <div>Operating Hours: {f.hours || 'Pending verification'}</div>
                <div>Live Bed Availability: HMIS Feed Not Connected (Zero Fabrication)</div>
                <div className="text-[10px] text-amber-400">Provenance: {f.verificationStatus}</div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between pt-2">
              <span className="font-mono text-xs text-mono-white">{f.distKm} km from Core</span>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1 text-xs font-medium text-mono-black"
              >
                <Navigation className="h-3 w-3" /> Navigate
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
