'use client';

import dynamic from 'next/dynamic';
import type { LayerKey } from './LeafletMapCanvas';

export type { LayerKey };

const DynamicLeafletMap = dynamic(() => import('./LeafletMapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="enterprise-card flex h-[500px] w-full items-center justify-center rounded-md">
      <div className="font-mono text-xs uppercase tracking-widest text-mono-grey">
        Loading Monochrome GIS Engine...
      </div>
    </div>
  ),
});

export function CommandMap(props: {
  heightClass?: string;
  focusLat?: number | null;
  focusLng?: number | null;
  focusZoom?: number;
  initialLayers?: Partial<Record<LayerKey, boolean>>;
  defaultLayersOpen?: boolean;
}) {
  return <DynamicLeafletMap {...props} />;
}
