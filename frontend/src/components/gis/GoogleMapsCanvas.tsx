'use client';

import React, { useEffect, useState } from 'react';
import { APIProvider, Map as GMap, Marker } from '@vis.gl/react-google-maps';
import { AlertTriangle, ExternalLink, MapPin } from 'lucide-react';
import { apiFetch } from '@/services/api';
import type { FacilityItem } from '@/types';

export default function GoogleMapsCanvas({
  heightClass = 'h-[500px]',
  focusLat,
  focusLng,
  focusZoom = 14,
}: {
  heightClass?: string;
  focusLat?: number | null;
  focusLng?: number | null;
  focusZoom?: number;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [selected, setSelected] = useState<FacilityItem | null>(null);

  useEffect(() => {
    apiFetch<{ facilities: FacilityItem[] }>('/facilities')
      .then((res) => setFacilities(res.facilities || []))
      .catch(() => {});
  }, []);

  if (!apiKey) {
    return (
      <div className={`enterprise-card flex flex-col justify-between rounded-md p-6 ${heightClass}`}>
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-500">
            <AlertTriangle className="h-3.5 w-3.5" />
            GOOGLE MAPS PLATFORM ADAPTER STANDBY (NO API KEY IN CLIENT ENV)
          </div>
          <h3 className="text-base font-semibold text-mono-white">
            Engine B: Google Maps Platform (@vis.gl/react-google-maps) Ready
          </h3>
          <p className="max-w-2xl text-xs leading-relaxed text-mono-grey">
            Set <code className="rounded bg-mono-surface px-1 py-0.5 text-mono-white">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to
            render Google Maps Platform tiles inline. In sandbox / demo deployments without billing keys, Leaflet Original and
            MapLibre GL JS provide full zero-cost Nashik–Trimbakeshwar GIS coverage, while external Google Maps handoff links
            below open live turn-by-turn directions.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {facilities.slice(0, 6).map((f) => (
            <a
              key={f.id}
              href={`https://www.google.com/maps/search/?api=1&query=${f.latitude},${f.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-start justify-between rounded border border-mono-border bg-mono-surface p-2.5 text-xs hover:border-mono-white"
            >
              <div>
                <div className="font-medium text-mono-white">{f.name}</div>
                <div className="mt-0.5 font-mono text-[10px] text-mono-grey">
                  {f.latitude.toFixed(4)}, {f.longitude.toFixed(4)}
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-mono-grey" />
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-md border border-mono-border ${heightClass}`}>
      <APIProvider apiKey={apiKey}>
        <GMap
          defaultCenter={{ lat: focusLat ?? 20.0085, lng: focusLng ?? 73.7921 }}
          defaultZoom={focusLat ? focusZoom : 13}
          gestureHandling="greedy"
          disableDefaultUI={false}
        >
          {facilities.map((f) => (
            <Marker
              key={f.id}
              position={{ lat: f.latitude, lng: f.longitude }}
              title={f.name}
              onClick={() => setSelected(f)}
            />
          ))}
        </GMap>
      </APIProvider>
      {selected && (
        <div className="enterprise-card absolute bottom-3 left-3 z-20 max-w-sm rounded-md p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-mono-white">
            <MapPin className="h-3.5 w-3.5" />
            {selected.name}
          </div>
          <p className="mt-1 text-[11px] text-mono-grey">{selected.address}</p>
        </div>
      )}
    </div>
  );
}
