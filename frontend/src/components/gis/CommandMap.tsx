'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import type { LayerKey } from './LeafletMapCanvas';

export type { LayerKey };
export type GisEngine = 'leaflet' | 'maplibre' | 'google';

const DynamicLeafletMap = dynamic(() => import('./LeafletMapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="enterprise-card flex h-[500px] w-full items-center justify-center rounded-md">
      <div className="font-mono text-xs uppercase tracking-widest text-mono-grey">
        Loading GIS Command Engine...
      </div>
    </div>
  ),
});

const DynamicMapLibreMap = dynamic(() => import('./MapLibreCanvas'), {
  ssr: false,
  loading: () => (
    <div className="enterprise-card flex h-[500px] w-full items-center justify-center rounded-md">
      <div className="font-mono text-xs uppercase tracking-widest text-mono-grey">
        Initializing MapLibre WebGL...
      </div>
    </div>
  ),
});

const DynamicGoogleMap = dynamic(() => import('./GoogleMapsCanvas'), {
  ssr: false,
});

export function CommandMap(props: {
  heightClass?: string;
  focusLat?: number | null;
  focusLng?: number | null;
  focusZoom?: number;
  initialLayers?: Partial<Record<LayerKey, boolean>>;
  defaultLayersOpen?: boolean;
  showEngineSwitcher?: boolean;
}) {
  const [engine, setEngine] = useState<GisEngine>('leaflet');
  const { showEngineSwitcher = true, ...mapProps } = props;

  return (
    <div className="space-y-2">
      {showEngineSwitcher && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-mono-border bg-mono-surface px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
              GIS Engine
            </span>
            <div className="flex rounded border border-mono-border bg-mono-card p-0.5">
              {(
                [
                  { id: 'leaflet', label: 'Leaflet Original' },
                  { id: 'maplibre', label: 'MapLibre GL (16 Layers)' },
                  { id: 'google', label: 'Google Maps' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setEngine(item.id)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    engine === item.id
                      ? 'bg-mono-white text-mono-black'
                      : 'text-mono-grey hover:text-mono-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <span className="font-mono text-[10px] text-mono-grey">
            Nashik–Trimbakeshwar Spatial Sector · Dual-Engine Ready
          </span>
        </div>
      )}

      {engine === 'leaflet' && <DynamicLeafletMap {...mapProps} />}
      {engine === 'maplibre' && (
        <DynamicMapLibreMap
          heightClass={mapProps.heightClass}
          focusLat={mapProps.focusLat}
          focusLng={mapProps.focusLng}
          focusZoom={mapProps.focusZoom}
        />
      )}
      {engine === 'google' && (
        <DynamicGoogleMap
          heightClass={mapProps.heightClass}
          focusLat={mapProps.focusLat}
          focusLng={mapProps.focusLng}
          focusZoom={mapProps.focusZoom}
        />
      )}
    </div>
  );
}
