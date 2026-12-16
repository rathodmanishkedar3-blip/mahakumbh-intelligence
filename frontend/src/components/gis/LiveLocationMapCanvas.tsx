'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import { Crosshair, Flame, Layers } from 'lucide-react';
import type { FacilityItem, Zone } from '@/types';

type BasemapId = 'osm' | 'satellite' | 'topo';

const BASEMAPS: Record<BasemapId, { label: string; url: string; attribution: string }> = {
  osm: {
    label: 'OSM Original',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Imagery',
  },
  topo: {
    label: 'Terrain',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Topo',
  },
};

function densityColor(level: string): string {
  switch (level) {
    case 'critical':
      return '#ef4444';
    case 'high':
      return '#f97316';
    case 'moderate':
      return '#eab308';
    default:
      return '#22c55e';
  }
}

export default function LiveLocationMapCanvas({
  userLat,
  userLng,
  accuracyMeters,
  isSimulatedGps,
  radiusKm,
  zones,
  zonesGeo,
  facilities,
}: {
  userLat: number;
  userLng: number;
  accuracyMeters: number;
  isSimulatedGps: boolean;
  radiusKm: number | null;
  zones: Array<Zone & { distKm: number }>;
  zonesGeo: GeoJSON.FeatureCollection | null;
  facilities: Array<FacilityItem & { distKm: number }>;
}) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const crowdLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<any>(null);
  const facLayerRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapId>('osm');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showZones, setShowZones] = useState(true);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [userLat, userLng],
      zoom: 14,
      zoomControl: true,
    });

    const tile = L.tileLayer(BASEMAPS.osm.url, {
      attribution: BASEMAPS.osm.attribution,
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    tileRef.current = tile;
    crowdLayerRef.current = L.layerGroup().addTo(map);
    facLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const switchBasemap = (id: BasemapId) => {
    setBasemap(id);
    if (!mapRef.current) return;
    if (tileRef.current) mapRef.current.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(BASEMAPS[id].url, {
      attribution: BASEMAPS[id].attribution,
      maxZoom: 19,
    }).addTo(mapRef.current);
  };

  // Render user GPS location + pairing pulse + radius ring
  useEffect(() => {
    const map = mapRef.current;
    const group = userLayerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (radiusKm && radiusKm > 0) {
      L.circle([userLat, userLng], {
        radius: radiusKm * 1000,
        color: '#2563eb',
        weight: 1.5,
        dashArray: '6 5',
        fillColor: '#3b82f6',
        fillOpacity: 0.06,
      }).addTo(group);
    }

    L.circle([userLat, userLng], {
      radius: Math.max(35, accuracyMeters),
      color: '#0ea5e9',
      weight: 1,
      fillColor: '#38bdf8',
      fillOpacity: 0.18,
    }).addTo(group);

    const icon = L.divIcon({
      className: '',
      html: `<div style="position:relative;transform:translate(-14px,-14px);width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span class="incident-pulse-ring" style="position:absolute;inset:0;border-radius:50%;border:2px solid #2563eb;background:rgba(37,99,235,0.25);"></span>
        <span style="width:14px;height:14px;border-radius:50%;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);position:relative;z-index:2;"></span>
      </div>`,
      iconSize: [0, 0],
    });

    L.marker([userLat, userLng], { icon })
      .bindPopup(
        `<div style="font-size:12px;min-width:190px;">
          <div style="font-family:monospace;font-size:10px;color:#2563eb;font-weight:700;">
            ${isSimulatedGps ? 'SIMULATED DEVICE GPS (DEMO)' : 'PAIRED LIVE DEVICE GPS'}
          </div>
          <div style="margin-top:3px;font-family:monospace;font-size:11px;color:var(--mono-white);">
            ${userLat.toFixed(5)}, ${userLng.toFixed(5)}
          </div>
          <div style="margin-top:2px;font-size:10px;color:var(--mono-grey);">
            Accuracy: ±${Math.round(accuracyMeters)}m
          </div>
        </div>`,
      )
      .addTo(group);
  }, [userLat, userLng, accuracyMeters, isSimulatedGps, radiusKm]);

  // Render live simulated crowd zones + heatmap
  useEffect(() => {
    const map = mapRef.current;
    const crowdGrp = crowdLayerRef.current;
    if (!map || !crowdGrp) return;
    crowdGrp.clearLayers();

    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
      heatLayerRef.current = null;
    }

    if (showZones && zonesGeo) {
      const zoneById = new Map(zones.map((z) => [z.id, z]));
      L.geoJSON(zonesGeo, {
        style: (feat) => {
          const id = String(feat?.properties?.id || '');
          const z = zoneById.get(id);
          const col = densityColor(z?.densityStatus || String(feat?.properties?.densityStatus || 'low'));
          return {
            color: col,
            weight: 2,
            fillColor: col,
            fillOpacity: 0.25,
          };
        },
        onEachFeature: (feat, layer) => {
          const id = String(feat?.properties?.id || '');
          const z = zoneById.get(id);
          if (!z) return;
          layer.bindPopup(
            `<div style="font-size:12px;min-width:205px;">
              <div style="font-family:monospace;font-size:10px;color:${densityColor(z.densityStatus)};font-weight:700;">
                SIMULATED CROWD · ${z.densityStatus.toUpperCase()} (${z.distKm} km away)
              </div>
              <div style="font-weight:600;color:var(--mono-white);margin-top:2px;">${z.code} · ${z.name}</div>
              <div style="font-size:11px;color:var(--mono-grey);margin-top:4px;">
                Est. Crowd: <b>${z.currentPopulation.toLocaleString('en-IN')}</b> (${z.occupancyPct}%)
              </div>
              <div style="font-size:10px;color:var(--mono-muted);margin-top:2px;">
                Density: ${z.densityPerSqm} persons/m² · Inflow ${z.incomingRatePerHr.toLocaleString('en-IN')}/hr
              </div>
            </div>`,
          );
        },
      }).addTo(crowdGrp);
    }

    if (showHeatmap && zones.length > 0 && (L as any).heatLayer) {
      const heatPts: Array<[number, number, number]> = [];
      for (const z of zones) {
        const intensity = Math.min(1, Math.max(0.25, z.occupancyPct / 95));
        heatPts.push([z.centroidLat, z.centroidLng, intensity]);
        // subtle jittered cluster points representing crowd spread within sector
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2;
          heatPts.push([
            z.centroidLat + Math.sin(ang) * 0.0022,
            z.centroidLng + Math.cos(ang) * 0.0022,
            intensity * 0.78,
          ]);
        }
      }
      heatLayerRef.current = (L as any)
        .heatLayer(heatPts, {
          radius: 34,
          blur: 24,
          maxZoom: 17,
          gradient: { 0.25: '#22c55e', 0.55: '#eab308', 0.78: '#f97316', 1.0: '#ef4444' },
        })
        .addTo(map);
    }
  }, [zones, zonesGeo, showZones, showHeatmap]);

  // Render nearby facilities
  useEffect(() => {
    const facGrp = facLayerRef.current;
    if (!facGrp) return;
    facGrp.clearLayers();
    for (const f of facilities.slice(0, 16)) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:50%;background:#111111;border:1.5px solid #ffffff;color:#ffffff;font-family:monospace;font-size:8px;font-weight:700;display:flex;align-items:center;justify-content:center;transform:translate(-9px,-9px);box-shadow:0 1px 4px rgba(0,0,0,0.4);">+</div>`,
        iconSize: [0, 0],
      });
      L.marker([f.latitude, f.longitude], { icon })
        .bindPopup(
          `<div style="font-size:12px;min-width:180px;">
            <div style="font-family:monospace;font-size:9px;color:var(--mono-grey);">${f.category.replace(/_/g, ' ').toUpperCase()} · ${f.distKm} km</div>
            <div style="font-weight:600;color:var(--mono-white);margin-top:2px;">${f.name}</div>
            <div style="font-size:10px;color:var(--mono-grey);margin-top:2px;">${f.address}</div>
          </div>`,
        )
        .addTo(facGrp);
    }
  }, [facilities]);

  return (
    <div className="enterprise-card flex h-[540px] flex-col overflow-hidden rounded-md">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border bg-mono-secondary px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => mapRef.current?.flyTo([userLat, userLng], 15, { duration: 0.7 })}
            className="inline-flex h-7 items-center gap-1 rounded bg-mono-white px-2.5 font-mono text-[10px] font-semibold text-mono-black hover:opacity-90"
          >
            <Crosshair className="h-3 w-3" /> Recenter My GPS
          </button>
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[10px] ${
              showHeatmap
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                : 'border-mono-border bg-mono-black text-mono-grey'
            }`}
          >
            <Flame className="h-3 w-3" /> Live Crowd Heatmap
          </button>
          <button
            type="button"
            onClick={() => setShowZones((v) => !v)}
            className={`inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[10px] ${
              showZones
                ? 'border-mono-white bg-mono-black text-mono-white'
                : 'border-mono-border bg-mono-black text-mono-grey'
            }`}
          >
            <Layers className="h-3 w-3" /> Density Zones
          </button>
        </div>

        <div className="flex overflow-hidden rounded border border-mono-border bg-mono-black">
          {(Object.keys(BASEMAPS) as BasemapId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => switchBasemap(id)}
              className={`h-7 px-2 font-mono text-[10px] uppercase ${
                basemap === id ? 'bg-mono-white text-mono-black font-semibold' : 'text-mono-grey hover:text-mono-white'
              }`}
            >
              {BASEMAPS[id].label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <div ref={mapElRef} className="z-0 h-full w-full" />
        <div className="absolute bottom-4 left-3 z-[400] rounded border border-mono-border bg-mono-secondary px-2.5 py-1.5 font-mono text-[10px] text-mono-text shadow">
          <span className="inline-block h-2 w-2 rounded-full bg-blue-500 mr-1.5" />
          Your Device GPS · Nearby Crowd (Low / Mod / High / Crit) — Simulated Telemetry
        </div>
      </div>
    </div>
  );
}
