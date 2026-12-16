'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ExternalLink, MapPin, Navigation, X } from 'lucide-react';
import { apiFetch } from '@/services/api';
import facilitiesSeed from '@/data/facilities16.json';
import type { FacilityItem } from '@/types';

const STATUS_COLOR: Record<string, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  critical: '#ef4444',
};

export default function MapLibreCanvas({
  heightClass = 'h-[500px]',
  focusLat,
  focusLng,
  focusZoom = 15,
}: {
  heightClass?: string;
  focusLat?: number | null;
  focusLng?: number | null;
  focusZoom?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [zonesGeo, setZonesGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [activeCategories, setActiveCategories] = useState<Set<string>>(
    () => new Set(facilitiesSeed.categories.map((c) => c.id)),
  );
  const [selectedFacility, setSelectedFacility] = useState<FacilityItem | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ facilities: FacilityItem[] }>('/facilities'),
      apiFetch<{ layers: { zones: GeoJSON.FeatureCollection } }>('/gis/layers'),
    ])
      .then(([facRes, gisRes]) => {
        setFacilities(facRes.facilities || []);
        setZonesGeo(gisRes.layers.zones || null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'osm-tiles',
            type: 'raster',
            source: 'osm',
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
      center: [focusLng ?? 73.7921, focusLat ?? 20.0085],
      zoom: focusLat ? focusZoom : 12.6,
    });
    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zonesGeo) return;

    const applyZones = () => {
      if (map.getSource('kumbh-zones')) {
        (map.getSource('kumbh-zones') as maplibregl.GeoJSONSource).setData(zonesGeo);
      } else {
        map.addSource('kumbh-zones', { type: 'geojson', data: zonesGeo });
        map.addLayer({
          id: 'kumbh-zones-fill',
          type: 'fill',
          source: 'kumbh-zones',
          paint: {
            'fill-color': [
              'match',
              ['get', 'densityStatus'],
              'low',
              STATUS_COLOR.low,
              'moderate',
              STATUS_COLOR.moderate,
              'high',
              STATUS_COLOR.high,
              'critical',
              STATUS_COLOR.critical,
              '#6b7280',
            ],
            'fill-opacity': 0.24,
          },
        });
        map.addLayer({
          id: 'kumbh-zones-outline',
          type: 'line',
          source: 'kumbh-zones',
          paint: {
            'line-color': '#111111',
            'line-width': 1.5,
          },
        });
      }
    };

    if (map.loaded()) applyZones();
    else map.once('load', applyZones);
  }, [zonesGeo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const visible = facilities.filter((f) => activeCategories.has(f.category));
    for (const f of visible) {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = f.name;
      el.className =
        'h-5 w-5 rounded-full border-2 border-white bg-[#111111] text-[8px] font-bold text-white shadow flex items-center justify-center hover:scale-125 transition-transform';
      const metaCat = facilitiesSeed.categories.find((c) => c.id === f.category);
      el.textContent = metaCat?.short || 'F';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setSelectedFacility(f);
      });

      const marker = new maplibregl.Marker({ element: el }).setLngLat([f.longitude, f.latitude]).addTo(map);
      markersRef.current.push(marker);
    }
  }, [facilities, activeCategories]);

  useEffect(() => {
    if (mapRef.current && focusLat && focusLng) {
      mapRef.current.flyTo({ center: [focusLng, focusLat], zoom: focusZoom, duration: 750 });
    }
  }, [focusLat, focusLng, focusZoom]);

  const toggleCategory = (id: string) => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleCount = useMemo(
    () => facilities.filter((f) => activeCategories.has(f.category)).length,
    [facilities, activeCategories],
  );

  return (
    <div className="space-y-2">
      {/* 16-Category Interactive Layer Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-mono-border bg-mono-surface p-2">
        <span className="px-1.5 font-mono text-[10px] uppercase tracking-wider text-mono-grey">
          MapLibre WebGL · {visibleCount}/{facilities.length} sites
        </span>
        <button
          type="button"
          onClick={() => setActiveCategories(new Set(facilitiesSeed.categories.map((c) => c.id)))}
          className="rounded border border-mono-border bg-mono-card px-2 py-0.5 text-[10px] text-mono-white hover:bg-mono-elevated"
        >
          All 16 Layers
        </button>
        <button
          type="button"
          onClick={() => setActiveCategories(new Set())}
          className="rounded border border-mono-border bg-mono-card px-2 py-0.5 text-[10px] text-mono-grey hover:text-mono-white"
        >
          Clear
        </button>
        {facilitiesSeed.categories.map((c) => {
          const on = activeCategories.has(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggleCategory(c.id)}
              className={`rounded border px-2 py-0.5 text-[10px] transition-colors ${
                on
                  ? 'border-mono-white bg-mono-white text-mono-black font-medium'
                  : 'border-mono-border bg-mono-card text-mono-grey hover:text-mono-white'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      <div className={`relative w-full overflow-hidden rounded-md border border-mono-border ${heightClass}`}>
        <div ref={containerRef} className="h-full w-full" />

        {selectedFacility && (
          <div className="enterprise-card absolute right-3 top-3 z-20 w-80 max-w-[calc(100%-24px)] rounded-md p-3.5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                  {selectedFacility.category.replace(/_/g, ' ')} · {selectedFacility.verificationStatus}
                </span>
                <h4 className="mt-0.5 text-sm font-semibold text-mono-white">{selectedFacility.name}</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFacility(null)}
                className="rounded p-1 text-mono-grey hover:bg-mono-elevated hover:text-mono-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-mono-secondary">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mono-grey" />
              {selectedFacility.address}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-mono-border pt-2 font-mono text-[11px]">
              <div>
                <span className="block text-[9px] text-mono-muted">STATUS</span>
                <span className="text-mono-white uppercase">{selectedFacility.status}</span>
              </div>
              <div>
                <span className="block text-[9px] text-mono-muted">HOURS</span>
                <span className="text-mono-white">{selectedFacility.hours || 'Not listed'}</span>
              </div>
              <div className="col-span-2">
                <span className="block text-[9px] text-mono-muted">CONTACT</span>
                <span className="text-mono-white">{selectedFacility.contact || 'Pending official verification'}</span>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedFacility.latitude},${selectedFacility.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="flex flex-1 items-center justify-center gap-1.5 rounded bg-mono-white px-2.5 py-1.5 text-xs font-medium text-mono-black hover:opacity-90"
              >
                <Navigation className="h-3.5 w-3.5" />
                Navigate
              </a>
              <a
                href={`https://www.openstreetmap.org/?mlat=${selectedFacility.latitude}&mlon=${selectedFacility.longitude}#map=17/${selectedFacility.latitude}/${selectedFacility.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1 rounded border border-mono-border px-2.5 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                OSM
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
