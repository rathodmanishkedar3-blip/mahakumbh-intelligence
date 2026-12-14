'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CommandMap } from '@/components/gis/CommandMap';
import { SimulatedTag } from '@/components/ui/Badges';

function LiveMapInner() {
  const params = useSearchParams();
  const lat = params.get('lat') ? Number(params.get('lat')) : null;
  const lng = params.get('lng') ? Number(params.get('lng')) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border pb-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold text-mono-white">Live GIS Command Map</h1>
            <SimulatedTag label="DEMONSTRATION GEOJSON" />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Full-color OpenStreetMap, Satellite, and Terrain GIS view for Nashik–Trimbakeshwar with thermal heatmap, zone polygons, facilities, and crowd corridors.
          </p>
        </div>
      </div>

      <CommandMap
        heightClass="h-[calc(100vh-156px)] min-h-[560px]"
        focusLat={lat}
        focusLng={lng}
        focusZoom={lat && lng ? 15.2 : 13}
        defaultLayersOpen={true}
      />
    </div>
  );
}

export default function LiveMapPage() {
  return (
    <Suspense fallback={<div className="enterprise-card h-[560px] animate-pulse rounded-md" />}>
      <LiveMapInner />
    </Suspense>
  );
}
