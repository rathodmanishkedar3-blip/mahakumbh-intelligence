'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Crosshair, ExternalLink, MapPin, Navigation, Search, Sparkles } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { CommandMap } from '@/components/gis/CommandMap';
import { SimulatedTag } from '@/components/ui/Badges';
import type { GlobalSearchResult } from '@/types';

const ENTITY_TYPES = [
  { id: 'all', label: 'All Entities' },
  { id: 'facility', label: '16 Facility Categories' },
  { id: 'zone', label: 'Mela Zones' },
  { id: 'citilinc_stop', label: 'CITILINC Stops' },
  { id: 'incident', label: 'Incidents' },
];

const QUICK_SEMANTIC_TAGS = ['trauma', 'bus', 'stay', 'food', 'police', 'water', 'toilet', 'Ramkund'];

export default function GlobalSearchPage() {
  const [query, setQuery] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [userGps, setUserGps] = useState<{ lat: number; lng: number } | null>(null);
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<GlobalSearchResult | null>(null);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (entityType !== 'all') params.set('type', entityType);
      if (userGps) {
        params.set('lat', String(userGps.lat));
        params.set('lng', String(userGps.lng));
      }
      const res = await apiFetch<{ results: GlobalSearchResult[] }>(`/search?${params.toString()}`);
      setResults(res.results || []);
      if (res.results?.length > 0 && !selected) {
        setSelected(res.results[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [query, entityType, userGps]);

  useEffect(() => {
    const t = setTimeout(() => {
      runSearch();
    }, 180);
    return () => clearTimeout(t);
  }, [runSearch]);

  const locateMe = () => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setUserGps({ lat: 20.0085, lng: 73.7921 }), // Nashik Ramkund reference fallback
      );
    } else {
      setUserGps({ lat: 20.0085, lng: 73.7921 });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Search className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">Unified Cross-Entity Global Search</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Synchronized search across Mela zones, all 16 facility categories, CITILINC stops & active incidents with semantic expansion
          </p>
        </div>

        <button
          type="button"
          onClick={locateMe}
          className="flex items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {userGps ? `Sorted by Distance (${userGps.lat.toFixed(3)}, ${userGps.lng.toFixed(3)})` : 'Sort by GPS Proximity'}
        </button>
      </div>

      {/* Search Bar & Filters */}
      <div className="enterprise-card space-y-3 rounded-md p-3.5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mono-grey" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search by name, sector, or intent (e.g. "trauma", "bus", "stay", "Ramkund")...'
              className="w-full rounded border border-mono-border bg-mono-surface py-2 pl-9 pr-3 text-sm text-mono-white placeholder:text-mono-grey focus:border-mono-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ENTITY_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setEntityType(t.id)}
                className={`rounded border px-2.5 py-1.5 text-xs transition-colors ${
                  entityType === t.id
                    ? 'border-mono-white bg-mono-white text-mono-black font-medium'
                    : 'border-mono-border bg-mono-surface text-mono-grey hover:text-mono-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="flex items-center gap-1 font-mono text-[10px] uppercase text-mono-grey">
            <Sparkles className="h-3 w-3" /> Semantic Queries:
          </span>
          {QUICK_SEMANTIC_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setQuery(tag)}
              className="rounded border border-mono-border bg-mono-surface px-2 py-0.5 font-mono text-[10px] text-mono-grey hover:border-mono-white hover:text-mono-white"
            >
              {tag}
            </button>
          ))}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="ml-auto font-mono text-[10px] text-mono-grey underline hover:text-mono-white"
            >
              Reset Query
            </button>
          )}
        </div>
      </div>

      {/* Split Screen Synchronized List + Map */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="enterprise-card flex max-h-[580px] flex-col rounded-md lg:col-span-5">
          <div className="flex items-center justify-between border-b border-mono-border px-3.5 py-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-mono-grey">
              {loading ? 'Searching...' : `${results.length} Matching Records`}
            </span>
          </div>
          <div className="flex-1 divide-y divide-mono-border overflow-y-auto">
            {results.length === 0 && !loading && (
              <div className="p-6 text-center text-xs text-mono-grey">No matching zones, facilities, stops, or incidents found.</div>
            )}
            {results.map((r) => {
              const active = selected?.id === r.id;
              return (
                <div
                  key={`${r.entityType}-${r.id}`}
                  onClick={() => setSelected(r)}
                  className={`cursor-pointer p-3 transition-colors ${
                    active ? 'bg-mono-elevated' : 'hover:bg-mono-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded border border-mono-border px-1.5 py-0.5 font-mono text-[9px] uppercase text-mono-grey">
                          {r.entityType.replace('_', ' ')}
                        </span>
                        <span className="font-mono text-[9px] text-amber-400">{r.verificationStatus}</span>
                      </div>
                      <h3 className="mt-1 text-xs font-semibold text-mono-white">{r.title}</h3>
                      <p className="mt-0.5 text-[11px] text-mono-grey">{r.subtitle}</p>
                    </div>
                    {r.distanceKm !== null && (
                      <span className="shrink-0 font-mono text-[11px] font-medium text-mono-white">{r.distanceKm} km</span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px]">
                    <Link href={r.href} className="inline-flex items-center gap-1 text-mono-white underline">
                      <ExternalLink className="h-3 w-3" /> Open Module
                    </Link>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${r.latitude},${r.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-mono-grey hover:text-mono-white"
                    >
                      <Navigation className="h-3 w-3" /> Directions
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7">
          <CommandMap
            heightClass="h-[530px]"
            focusLat={selected?.latitude ?? 20.0085}
            focusLng={selected?.longitude ?? 73.7921}
            focusZoom={selected ? 16 : 13}
          />
          {selected && (
            <div className="enterprise-card mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-mono-white" />
                <span className="font-semibold text-mono-white">{selected.title}</span>
                <span className="font-mono text-[10px] text-mono-grey">
                  ({selected.latitude.toFixed(4)}, {selected.longitude.toFixed(4)})
                </span>
              </div>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selected.latitude},${selected.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1 text-[11px] font-medium text-mono-black"
              >
                <Navigation className="h-3 w-3" /> Navigate
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
