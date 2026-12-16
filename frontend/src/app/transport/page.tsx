'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Bus, Crosshair, ExternalLink, Navigation, Plus, Route, ShieldCheck } from 'lucide-react';
import { apiFetch, haversineDistanceKmClient } from '@/services/api';
import { SimulatedTag } from '@/components/ui/Badges';
import type { CitilincRoute, CitilincStop } from '@/types';

interface TransportPayload {
  demoMode: boolean;
  officialChannels: { website: string; androidApp: string; iosApp: string; agency: string };
  adapterReadiness: { gtfsStatic: string; liveBusGpsEta: string };
  stops: CitilincStop[];
  routes: CitilincRoute[];
}

export default function CitilincTransportPage() {
  const [data, setData] = useState<TransportPayload | null>(null);
  const [userGps, setUserGps] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<CitilincRoute | null>(null);
  const [showAddStop, setShowAddStop] = useState(false);
  const [stopForm, setStopForm] = useState({ name: '', stopCode: '', latitude: '20.0065', longitude: '73.7920', accessibility: 'Step-free bay' });
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = () => {
    apiFetch<TransportPayload>('/transport')
      .then((res) => {
        setData(res);
        if (res.routes.length > 0 && !selectedRoute) setSelectedRoute(res.routes[0]);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const locateNearestStop = () => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setUserGps({ lat: 20.0085, lng: 73.7921 }),
      );
    } else {
      setUserGps({ lat: 20.0085, lng: 73.7921 });
    }
  };

  const rankedStops = useMemo(() => {
    if (!data) return [];
    const refLat = userGps?.lat ?? 20.0085;
    const refLng = userGps?.lng ?? 73.7921;
    return data.stops
      .map((s) => ({
        ...s,
        distanceKm: haversineDistanceKmClient(refLat, refLng, s.latitude, s.longitude),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [data, userGps]);

  const handleCreateStop = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/transport/stops', {
        method: 'POST',
        body: JSON.stringify({
          name: stopForm.name,
          stopCode: stopForm.stopCode,
          latitude: Number(stopForm.latitude),
          longitude: Number(stopForm.longitude),
          shelter: true,
          accessibility: stopForm.accessibility,
        }),
      });
      setStopForm({ name: '', stopCode: '', latitude: '20.0065', longitude: '73.7920', accessibility: 'Step-free bay' });
      setShowAddStop(false);
      setNotice('Registered CITILINC stop cleanly.');
      loadData();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Unable to register stop');
    }
  };

  if (!data) {
    return (
      <div className="enterprise-card flex h-72 items-center justify-center rounded-md">
        <span className="font-mono text-xs text-mono-grey">Loading CITILINC Public Transit Console...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bus className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">CITILINC Public Transit & Shuttle Operations</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            {data.officialChannels.agency} · GPS Nearest-Stop Discovery, Corridor Sequences & GTFS/AVL Adapter Readiness
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={locateNearestStop}
            className="flex items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
          >
            <Crosshair className="h-3.5 w-3.5" />
            {userGps ? 'GPS Nearest Ranked' : 'Find Nearest Stop (GPS)'}
          </button>
          <button
            type="button"
            onClick={() => setShowAddStop((s) => !s)}
            className="flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Stop
          </button>
        </div>
      </div>

      {/* Official CITILINC Portal & Honest Adapter Banner */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="enterprise-card flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5 lg:col-span-8">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Official Verified CITILINC Channels
            </div>
            <p className="mt-1 text-xs text-mono-grey">
              Access verified Nashik Municipal bus timetables directly from official NMPML web and mobile channels.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={data.officialChannels.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1.5 text-xs font-medium text-mono-black"
            >
              CITILINC Web Portal <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={data.officialChannels.androidApp}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-mono-border px-2.5 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
            >
              Android App <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={data.officialChannels.iosApp}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-mono-border px-2.5 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
            >
              iOS App <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        <div className="enterprise-card rounded-md p-3.5 lg:col-span-4">
          <div className="font-mono text-[10px] uppercase text-amber-400">GTFS-RT / GPS Live Feed Status</div>
          <div className="mt-1 text-xs font-medium text-mono-white">{data.adapterReadiness.liveBusGpsEta}</div>
          <div className="mt-0.5 font-mono text-[10px] text-mono-grey">
            GTFS Static Adapter: {data.adapterReadiness.gtfsStatic}
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
          {notice}
        </div>
      )}

      {showAddStop && (
        <form onSubmit={handleCreateStop} className="enterprise-card grid grid-cols-1 gap-3 rounded-md p-4 sm:grid-cols-5">
          <input
            required
            placeholder="Stop Name"
            value={stopForm.name}
            onChange={(e) => setStopForm({ ...stopForm, name: e.target.value })}
            className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white sm:col-span-2"
          />
          <input
            required
            placeholder="Code (e.g. NMP-118)"
            value={stopForm.stopCode}
            onChange={(e) => setStopForm({ ...stopForm, stopCode: e.target.value })}
            className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
          />
          <input
            required
            type="number"
            step="0.0001"
            placeholder="Latitude"
            value={stopForm.latitude}
            onChange={(e) => setStopForm({ ...stopForm, latitude: e.target.value })}
            className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
          />
          <div className="flex gap-2">
            <input
              required
              type="number"
              step="0.0001"
              placeholder="Longitude"
              value={stopForm.longitude}
              onChange={(e) => setStopForm({ ...stopForm, longitude: e.target.value })}
              className="w-full rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
            />
            <button type="submit" className="shrink-0 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black">
              Save
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Nearest Stops Directory */}
        <div className="enterprise-card rounded-md p-4 lg:col-span-6">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-mono-white">
            CITILINC Bus Stops ({rankedStops.length})
          </h2>
          <div className="mt-3 space-y-2">
            {rankedStops.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded border border-mono-border bg-mono-surface p-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-mono-border px-1.5 py-0.5 font-mono text-[10px] text-mono-white">
                      {s.stopCode}
                    </span>
                    <span className="text-xs font-semibold text-mono-white">{s.name}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-mono-grey">
                    {s.accessibility} · {s.shelter ? 'Covered Shelter' : 'Open Bay'} · {s.distanceKm} km away
                  </div>
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1 text-[11px] font-medium text-mono-black"
                >
                  <Navigation className="h-3 w-3" /> Walk
                </a>
              </div>
            ))}
          </div>
        </div>

        {/* Route Corridors & Stop Sequence Explorer */}
        <div className="enterprise-card rounded-md p-4 lg:col-span-6">
          <h2 className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-mono-white">
            <Route className="h-3.5 w-3.5" /> Shuttle Corridor Explorer ({data.routes.length})
          </h2>
          <div className="mt-3 space-y-2">
            {data.routes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRoute(r)}
                className={`w-full rounded border p-3 text-left transition-colors ${
                  selectedRoute?.id === r.id
                    ? 'border-mono-white bg-mono-elevated'
                    : 'border-mono-border bg-mono-surface hover:border-mono-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-mono-white">{r.code}</span>
                  <span className="rounded border border-mono-border px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-400">
                    {r.status}
                  </span>
                </div>
                <div className="mt-1 text-xs font-medium text-mono-white">{r.name}</div>
                <div className="mt-0.5 text-[11px] text-mono-grey">{r.frequencyNote}</div>
              </button>
            ))}
          </div>

          {selectedRoute && (
            <div className="mt-4 rounded border border-mono-border bg-mono-surface p-3">
              <div className="font-mono text-[10px] uppercase text-mono-grey">
                Stop Sequence · {selectedRoute.code}
              </div>
              <ol className="mt-2 space-y-1.5">
                {selectedRoute.stops.map((st) => (
                  <li key={st.stopId} className="flex items-center gap-2 text-xs text-mono-white">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-mono-white font-mono text-[10px] font-bold text-mono-black">
                      {st.sequenceOrder}
                    </span>
                    <span className="font-mono text-[10px] text-mono-grey">{st.stopCode}</span>
                    <span>{st.name}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
