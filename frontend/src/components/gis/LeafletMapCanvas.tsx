'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import {
  Compass,
  Expand,
  Layers,
  MapPin,
  Minimize2,
  Navigation,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';

export interface GisLayersPayload {
  demoMode: boolean;
  isSimulated: boolean;
  disclaimer: string;
  layers: {
    zones: GeoJSON.FeatureCollection;
    heatmap: GeoJSON.FeatureCollection;
    locations: GeoJSON.FeatureCollection;
    gates: GeoJSON.FeatureCollection;
    incidents: GeoJSON.FeatureCollection;
    roadsAndBridges: GeoJSON.FeatureCollection;
    crowdMovement: GeoJSON.FeatureCollection;
  };
}

export type LayerKey =
  | 'heatmap'
  | 'density'
  | 'locations'
  | 'incidents'
  | 'gates'
  | 'roads'
  | 'boundaries'
  | 'movement';

type BasemapId = 'osm' | 'satellite' | 'topo' | 'dark_mono';

const BASEMAPS: Record<
  BasemapId,
  { label: string; url: string; attribution: string; maxZoom: number; filterClass: string }
> = {
  osm: {
    label: 'OSM Original',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    filterClass: '',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Imagery',
    maxZoom: 18,
    filterClass: '',
  },
  topo: {
    label: 'Terrain',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Topo',
    maxZoom: 18,
    filterClass: '',
  },
  dark_mono: {
    label: 'Dark Mono',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    filterClass: 'mono-dark-tiles',
  },
};

const LAYER_LABELS: Array<{ key: LayerKey; label: string; dotClass: string }> = [
  { key: 'heatmap', label: 'Population Heatmap', dotClass: 'bg-cyan-400' },
  { key: 'density', label: 'Crowd Density Zones', dotClass: 'bg-orange-400' },
  { key: 'locations', label: 'Facility Markers', dotClass: 'bg-blue-400' },
  { key: 'incidents', label: 'Emergency Incidents', dotClass: 'bg-red-500' },
  { key: 'gates', label: 'Entry & Exit Gates', dotClass: 'bg-emerald-500' },
  { key: 'roads', label: 'Roads & Bridges', dotClass: 'bg-indigo-400' },
  { key: 'boundaries', label: 'Admin Boundaries', dotClass: 'bg-mono-white' },
  { key: 'movement', label: 'Crowd Movement Flow', dotClass: 'bg-amber-400' },
];

const CATEGORY_COLORS: Record<string, string> = {
  ghat: '#06b6d4',
  temple: '#f59e0b',
  hospital: '#ef4444',
  medical_camp: '#f97316',
  police_station: '#2563eb',
  fire_station: '#dc2626',
  bus_stop: '#0284c7',
  guesthouse: '#7c3aed',
  restaurant: '#d97706',
  hotel: '#db2777',
  parking: '#6366f1',
  toilet: '#0d9488',
  drinking_water: '#0ea5e9',
  gate: '#16a34a',
  control_room: '#0f172a',
};

const CATEGORY_SHORT: Record<string, string> = {
  ghat: 'GT',
  temple: 'TM',
  hospital: 'HP',
  medical_camp: 'MC',
  police_station: 'PL',
  fire_station: 'FR',
  bus_stop: 'BS',
  guesthouse: 'GH',
  restaurant: 'RS',
  hotel: 'HT',
  parking: 'PK',
  toilet: 'WC',
  drinking_water: 'DW',
  gate: 'EG',
  control_room: 'CC',
};

const CATEGORY_LABELS: Record<string, string> = {
  bus_stop: 'Bus Stop',
  hospital: 'Hospital',
  guesthouse: 'Guesthouse',
  restaurant: 'Restaurant',
  hotel: 'Hotel',
  police_station: 'Police Station',
  ghat: 'Ghat',
  temple: 'Temple',
  medical_camp: 'Medical Camp',
  fire_station: 'Fire Station',
  parking: 'Parking Area',
  toilet: 'Public Toilet',
  drinking_water: 'Drinking Water',
  gate: 'Entry/Exit Gate',
  control_room: 'Control Room',
};

function densityColor(status: string): string {
  switch (status) {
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

function severityColor(sev: string): string {
  switch (sev) {
    case 'critical':
      return '#ef4444';
    case 'high':
      return '#f97316';
    case 'medium':
      return '#eab308';
    default:
      return '#3b82f6';
  }
}

function movementColor(level: string): string {
  switch (level) {
    case 'bottleneck':
      return '#ef4444';
    case 'heavy':
      return '#f97316';
    case 'moderate':
      return '#eab308';
    default:
      return '#06b6d4';
  }
}

export default function LeafletMapCanvas({
  heightClass = 'h-[560px]',
  focusLat,
  focusLng,
  focusZoom,
  initialLayers,
  defaultLayersOpen = false,
}: {
  heightClass?: string;
  focusLat?: number | null;
  focusLng?: number | null;
  focusZoom?: number;
  initialLayers?: Partial<Record<LayerKey, boolean>>;
  defaultLayersOpen?: boolean;
}) {
  const { telemetryTick } = useCommand();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerGroupsRef = useRef<Record<LayerKey, L.LayerGroup> | null>(null);

  const [gisData, setGisData] = useState<GisLayersPayload | null>(null);
  const [basemap, setBasemap] = useState<BasemapId>('osm');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layerMenuOpen, setLayerMenuOpen] = useState(defaultLayersOpen);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [visibleLayers, setVisibleLayers] = useState<Record<LayerKey, boolean>>({
    heatmap: true,
    density: true,
    locations: true,
    incidents: true,
    gates: true,
    roads: true,
    boundaries: true,
    movement: true,
    ...initialLayers,
  });

  useEffect(() => {
    let active = true;
    apiFetch<GisLayersPayload>('/gis/layers')
      .then((data) => {
        if (active) setGisData(data);
      })
      .catch(() => {
        // graceful handling
      });
    return () => {
      active = false;
    };
  }, [telemetryTick]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [focusLat ?? 20.004, focusLng ?? 73.798],
      zoom: focusZoom ?? 13,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);

    const cfg = BASEMAPS[basemap];
    const tile = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileRef.current = tile;

    const groups: Record<LayerKey, L.LayerGroup> = {
      heatmap: L.layerGroup().addTo(map),
      density: L.layerGroup().addTo(map),
      boundaries: L.layerGroup().addTo(map),
      roads: L.layerGroup().addTo(map),
      movement: L.layerGroup().addTo(map),
      gates: L.layerGroup().addTo(map),
      locations: L.layerGroup().addTo(map),
      incidents: L.layerGroup().addTo(map),
    };
    layerGroupsRef.current = groups;
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerGroupsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || focusLat == null || focusLng == null) return;
    mapRef.current.flyTo([focusLat, focusLng], focusZoom ?? 15, { duration: 0.85 });
  }, [focusLat, focusLng, focusZoom]);

  const switchBasemap = (next: BasemapId) => {
    setBasemap(next);
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const cfg = BASEMAPS[next];
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileRef.current.bringToBack();
  };

  const filteredLocations = useMemo(() => {
    if (!gisData) return [];
    if (categoryFilter === 'all') return gisData.layers.locations.features;
    return gisData.layers.locations.features.filter(
      (f) => f.properties?.category === categoryFilter,
    );
  }, [gisData, categoryFilter]);

  useEffect(() => {
    const map = mapRef.current;
    const groups = layerGroupsRef.current;
    if (!map || !groups || !gisData) return;

    // 1. Full-Color Thermal Heatmap
    groups.heatmap.clearLayers();
    const heatPoints = gisData.layers.heatmap.features.map((f) => {
      const coords = (f.geometry as GeoJSON.Point).coordinates;
      const weight = Number(f.properties?.weight || 0.5);
      return [coords[1], coords[0], weight] as [number, number, number];
    });
    const heatFn = (L as unknown as { heatLayer?: Function }).heatLayer;
    if (heatFn && heatPoints.length > 0) {
      const heat = heatFn(heatPoints, {
        radius: 36,
        blur: 24,
        maxZoom: 16,
        minOpacity: 0.35,
        gradient: {
          0.2: '#06b6d4',
          0.45: '#22c55e',
          0.7: '#f97316',
          1.0: '#ef4444',
        },
      });
      groups.heatmap.addLayer(heat);
    }

    // 2. Full-Color Crowd Density Polygons
    groups.density.clearLayers();
    L.geoJSON(gisData.layers.zones, {
      style: (feat) => {
        const st = String(feat?.properties?.densityStatus || 'low');
        const col = densityColor(st);
        return {
          color: col,
          weight: 1.5,
          opacity: 0.75,
          fillColor: col,
          fillOpacity: 0.22,
        };
      },
      onEachFeature: (feat, layer) => {
        const p = (feat.properties || {}) as Record<string, any>;
        layer.bindPopup(
          `<div style="min-width:225px;font-size:12px;">
            <div style="font-family:monospace;font-size:10px;color:#0284c7;margin-bottom:3px;">SIMULATED ZONE • ${p.code}</div>
            <div style="font-weight:600;color:var(--mono-white);font-size:13px;">${p.name}</div>
            <div style="color:var(--mono-grey);font-size:11px;margin-top:2px;">Sector: ${p.sector}</div>
            <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:5px;font-size:11px;background:var(--mono-secondary);border:1px solid var(--mono-border);padding:6px;border-radius:4px;">
              <div>Pop: <b style="color:var(--mono-white)">${Number(p.currentPopulation).toLocaleString()}</b></div>
              <div>Cap: <b style="color:var(--mono-white)">${Number(p.capacity).toLocaleString()}</b></div>
              <div>Occupancy: <b style="color:var(--mono-white)">${p.occupancyPct}%</b></div>
              <div>Density: <b style="color:var(--mono-white)">${p.densityPerSqm} pax/m²</b></div>
            </div>
            <div style="margin-top:6px;font-size:10px;color:var(--mono-muted);">Source: ${p.dataSource} (${Math.round(Number(p.confidence) * 100)}% conf.)</div>
          </div>`,
        );
        layer.on('mouseover', () => {
          (layer as L.Path).setStyle({ fillOpacity: 0.36, weight: 2.5 });
        });
        layer.on('mouseout', () => {
          (layer as L.Path).setStyle({ fillOpacity: 0.22, weight: 1.5 });
        });
      },
    }).addTo(groups.density);

    // 3. Administrative Boundaries + Tooltips
    groups.boundaries.clearLayers();
    L.geoJSON(gisData.layers.zones, {
      style: (feat) => {
        const st = String(feat?.properties?.densityStatus || 'low');
        return {
          color: densityColor(st),
          weight: 2,
          dashArray: '5 4',
          fillOpacity: 0,
        };
      },
      onEachFeature: (feat, layer) => {
        const p = (feat.properties || {}) as Record<string, any>;
        layer.bindTooltip(`${p.code} • ${p.occupancyPct}%`, {
          permanent: true,
          direction: 'center',
          className: 'iccc-zone-tooltip',
        });
      },
    }).addTo(groups.boundaries);

    // 4. Roads & Bridges
    groups.roads.clearLayers();
    L.geoJSON(gisData.layers.roadsAndBridges, {
      style: {
        color: '#4f46e5',
        weight: 3,
        opacity: 0.85,
      },
      onEachFeature: (feat, layer) => {
        const p = (feat.properties || {}) as Record<string, any>;
        layer.bindPopup(
          `<div style="font-size:12px;">
            <div style="font-family:monospace;font-size:10px;color:#4f46e5;">INFRASTRUCTURE AXIS (DEMO)</div>
            <div style="font-weight:600;color:var(--mono-white);margin-top:2px;">${p.name}</div>
            <div style="color:var(--mono-grey);font-size:11px;margin-top:3px;">Type: ${p.kind} • Status: ${p.status}</div>
          </div>`,
        );
      },
    }).addTo(groups.roads);

    // 5. Crowd Movement Corridors
    groups.movement.clearLayers();
    for (const feat of gisData.layers.crowdMovement.features) {
      const coords = (feat.geometry as GeoJSON.LineString).coordinates;
      const latLngs = coords.map((c) => [c[1], c[0]] as [number, number]);
      const p = (feat.properties || {}) as Record<string, any>;
      const col = movementColor(String(p.congestionLevel));

      const line = L.polyline(latLngs, {
        color: col,
        weight: 4,
        opacity: 0.92,
        dashArray: '8 6',
        className: 'crowd-flow-animated',
      });

      line.bindPopup(
        `<div style="font-size:12px;">
          <div style="font-family:monospace;font-size:10px;color:#d97706;">SIMULATED CROWD CORRIDOR</div>
          <div style="font-weight:600;color:var(--mono-white);margin-top:2px;">${p.corridorName}</div>
          <div style="margin-top:5px;font-size:11px;">Flow: <b>${p.flowRatePerMin} pax/min</b> • Velocity: <b>${p.velocityMps} m/s</b></div>
          <div style="margin-top:2px;font-size:11px;">Congestion: <b style="text-transform:uppercase;color:${col}">${p.congestionLevel}</b></div>
        </div>`,
      );
      line.addTo(groups.movement);

      if (latLngs.length >= 2) {
        const midLat = (latLngs[0][0] + latLngs[1][0]) / 2;
        const midLng = (latLngs[0][1] + latLngs[1][1]) / 2;
        const badgeIcon = L.divIcon({
          className: '',
          html: `<div style="background:#111111;border:1px solid ${col};color:#ffffff;font-family:monospace;font-size:9px;padding:1px 5px;border-radius:3px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.6);transform:translate(-50%,-50%);">${p.flowRatePerMin}/m</div>`,
          iconSize: [0, 0],
        });
        L.marker([midLat, midLng], { icon: badgeIcon, interactive: false }).addTo(groups.movement);
      }
    }

    // 6. Entry & Exit Gates
    groups.gates.clearLayers();
    for (const feat of gisData.layers.gates.features) {
      const [lng, lat] = (feat.geometry as GeoJSON.Point).coordinates;
      const p = (feat.properties || {}) as Record<string, any>;
      L.circleMarker([lat, lng], {
        radius: 11,
        color: '#16a34a',
        weight: 2,
        fillColor: '#22c55e',
        fillOpacity: 0.2,
      })
        .bindPopup(
          `<div style="font-size:12px;">
            <div style="font-family:monospace;font-size:10px;color:#16a34a;">ENTRY / EXIT GATE (DEMO)</div>
            <div style="font-weight:600;color:var(--mono-white);">${p.name}</div>
            <div style="color:var(--mono-grey);font-size:11px;margin-top:2px;">${p.address}</div>
          </div>`,
        )
        .addTo(groups.gates);
    }

    // 7. Color-Coded Facility Markers
    groups.locations.clearLayers();
    for (const feat of filteredLocations) {
      const [lng, lat] = (feat.geometry as GeoJSON.Point).coordinates;
      const p = (feat.properties || {}) as Record<string, any>;
      const cat = String(p.category || 'control_room');
      const col = CATEGORY_COLORS[cat] || '#2563eb';
      const abbr = CATEGORY_SHORT[cat] || 'PT';

      const icon = L.divIcon({
        className: '',
        html: `<div style="width:24px;height:24px;border-radius:50%;background:${col};border:2px solid #ffffff;color:#ffffff;display:flex;align-items:center;justify-content:center;font-family:monospace;font-size:9px;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,0.45);transform:translate(-12px,-12px);">${abbr}</div>`,
        iconSize: [0, 0],
      });

      L.marker([lat, lng], { icon })
        .bindPopup(
          `<div style="min-width:215px;font-size:12px;">
            <div style="font-family:monospace;font-size:10px;color:${col};margin-bottom:3px;">DEMO FACILITY • ${cat.replace('_', ' ').toUpperCase()}</div>
            <div style="font-weight:600;color:var(--mono-white);">${p.name}</div>
            <div style="color:var(--mono-grey);font-size:11px;margin-top:2px;">${p.address}</div>
            <div style="margin-top:6px;display:flex;justify-content:space-between;font-size:11px;border-top:1px solid var(--mono-border);padding-top:5px;">
              <span>Zone: <b style="color:var(--mono-white)">${p.zoneId || 'N/A'}</b></span>
              <span>Status: <b style="text-transform:uppercase">${p.status}</b></span>
            </div>
            ${p.contactInfo ? `<div style="margin-top:4px;font-size:10px;color:var(--mono-muted);">${p.contactInfo}</div>` : ''}
          </div>`,
        )
        .addTo(groups.locations);
    }

    // 8. Emergency Incidents
    groups.incidents.clearLayers();
    for (const feat of gisData.layers.incidents.features) {
      const [lng, lat] = (feat.geometry as GeoJSON.Point).coordinates;
      const p = (feat.properties || {}) as Record<string, any>;
      const col = severityColor(String(p.severity));

      const icon = L.divIcon({
        className: '',
        html: `<div style="position:relative;transform:translate(-13px,-13px);width:26px;height:26px;display:flex;align-items:center;justify-content:center;">
          <span class="incident-pulse-ring" style="position:absolute;inset:0;border-radius:50%;border:2px solid ${col};background:${col}33;"></span>
          <span style="width:12px;height:12px;border-radius:50%;background:${col};border:2px solid #ffffff;box-shadow:0 0 10px ${col};position:relative;z-index:2;"></span>
        </div>`,
        iconSize: [0, 0],
      });

      L.marker([lat, lng], { icon })
        .bindPopup(
          `<div style="min-width:220px;font-size:12px;">
            <div style="font-family:monospace;font-size:10px;color:${col};margin-bottom:3px;">SIMULATED INCIDENT • ${String(p.severity).toUpperCase()}</div>
            <div style="font-weight:600;color:var(--mono-white);">${p.title}</div>
            <div style="color:var(--mono-text);font-size:11px;margin-top:4px;">Location: ${p.locationName}</div>
            <div style="color:var(--mono-grey);font-size:11px;margin-top:2px;">Unit: ${p.respondingUnit}</div>
            <div style="color:var(--mono-muted);font-size:10px;font-family:monospace;margin-top:4px;">Status: ${String(p.status).toUpperCase()}</div>
          </div>`,
        )
        .addTo(groups.incidents);
    }
  }, [gisData, filteredLocations]);

  useEffect(() => {
    const map = mapRef.current;
    const groups = layerGroupsRef.current;
    if (!map || !groups) return;

    (Object.keys(groups) as LayerKey[]).forEach((k) => {
      const grp = groups[k];
      if (visibleLayers[k]) {
        if (!map.hasLayer(grp)) map.addLayer(grp);
      } else {
        if (map.hasLayer(grp)) map.removeLayer(grp);
      }
    });
  }, [visibleLayers]);

  const searchResults = useMemo(() => {
    if (!gisData || !searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();

    const zoneMatches = gisData.layers.zones.features
      .filter(
        (f) =>
          String(f.properties?.name || '').toLowerCase().includes(q) ||
          String(f.properties?.code || '').toLowerCase().includes(q),
      )
      .map((f) => {
        const ring = (f.geometry as GeoJSON.Polygon).coordinates[0];
        const lng = ring.reduce((s, c) => s + c[0], 0) / ring.length;
        const lat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
        return {
          id: String(f.properties?.id),
          label: `${f.properties?.code} — ${f.properties?.name}`,
          kind: 'Zone',
          latLng: [lat, lng] as [number, number],
        };
      });

    const locMatches = gisData.layers.locations.features
      .filter((f) => String(f.properties?.name || '').toLowerCase().includes(q))
      .map((f) => {
        const coords = (f.geometry as GeoJSON.Point).coordinates;
        return {
          id: String(f.properties?.id),
          label: String(f.properties?.name),
          kind: CATEGORY_LABELS[String(f.properties?.category)] || 'Facility',
          latLng: [coords[1], coords[0]] as [number, number],
        };
      });

    return [...zoneMatches, ...locMatches].slice(0, 8);
  }, [gisData, searchQuery]);

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen();
      setIsFullscreen(true);
      setTimeout(() => mapRef.current?.invalidateSize(), 200);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
      setTimeout(() => mapRef.current?.invalidateSize(), 200);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={`flex flex-col overflow-hidden rounded-md border border-mono-border bg-mono-card ${
        isFullscreen ? 'h-screen w-screen' : heightClass
      }`}
    >
      {/* Monochrome Map Control Bar */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-mono-border bg-mono-secondary px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative w-52 sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-mono-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search zones, hospitals, bus stops..."
              className="h-7 w-full rounded border border-mono-border bg-mono-black pl-8 pr-2.5 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
            />
            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded border border-mono-border bg-mono-secondary shadow-2xl z-[500]">
                {searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      mapRef.current?.flyTo(item.latLng, 15, { duration: 0.85 });
                      setSearchQuery('');
                    }}
                    className="flex w-full items-center justify-between border-b border-mono-border/50 px-3 py-2 text-left text-xs hover:bg-mono-elevated"
                  >
                    <span className="truncate text-mono-white">{item.label}</span>
                    <span className="ml-2 shrink-0 font-mono text-[10px] text-mono-grey">
                      {item.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => mapRef.current?.flyTo([20.004, 73.798], 13, { duration: 0.85 })}
            className="flex h-7 items-center gap-1 rounded border border-mono-border bg-mono-black px-2 font-mono text-[10px] text-mono-text hover:bg-mono-elevated"
          >
            <Navigation className="h-3 w-3 text-mono-grey" />
            Nashik
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.flyTo([19.9322, 73.531], 14, { duration: 0.85 })}
            className="flex h-7 items-center gap-1 rounded border border-mono-border bg-mono-black px-2 font-mono text-[10px] text-mono-text hover:bg-mono-elevated"
          >
            <MapPin className="h-3 w-3 text-mono-grey" />
            Trimbak
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.flyTo([19.972, 73.68], 11.3, { duration: 0.85 })}
            className="flex h-7 items-center gap-1 rounded border border-mono-border bg-mono-black px-2 font-mono text-[10px] text-mono-text hover:bg-mono-elevated"
          >
            <Compass className="h-3 w-3 text-mono-grey" />
            Corridor
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex overflow-hidden rounded border border-mono-border bg-mono-black">
            {(Object.keys(BASEMAPS) as BasemapId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => switchBasemap(id)}
                className={`h-7 px-2 font-mono text-[10px] uppercase transition ${
                  basemap === id
                    ? 'bg-mono-white text-mono-black font-semibold'
                    : 'text-mono-grey hover:text-mono-white'
                }`}
              >
                {BASEMAPS[id].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLayerMenuOpen((v) => !v)}
            className={`flex h-7 items-center gap-1 rounded border px-2.5 font-mono text-[10px] uppercase ${
              layerMenuOpen
                ? 'border-mono-white bg-mono-white text-mono-black font-semibold'
                : 'border-mono-border bg-mono-black text-mono-text hover:bg-mono-elevated'
            }`}
          >
            <Layers className="h-3 w-3" />
            Layers
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex h-7 w-7 items-center justify-center rounded border border-mono-border bg-mono-black text-mono-text hover:bg-mono-elevated"
            aria-label="Toggle fullscreen map"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Map Viewport (Original Full-Color Tiles by Default) */}
      <div className={`relative flex-1 min-h-0 ${BASEMAPS[basemap].filterClass}`}>
        <div ref={mapElRef} className="h-full w-full z-0" />

        {/* Layer Control Drawer */}
        {layerMenuOpen && (
          <div className="absolute right-3 top-3 z-[400] w-60 rounded-md border border-mono-border bg-mono-secondary/95 p-3 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between border-b border-mono-border pb-2">
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase text-mono-white">
                <SlidersHorizontal className="h-3 w-3 text-mono-grey" />
                Map Layers
              </span>
              <span className="font-mono text-[9px] text-mono-muted">DEMO</span>
            </div>

            <div className="mt-2 space-y-1.5">
              {LAYER_LABELS.map((l) => (
                <label key={l.key} className="flex cursor-pointer items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-mono-text">
                    <span className={`h-2 w-2 rounded-full ${l.dotClass}`} />
                    {l.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={visibleLayers[l.key]}
                    onChange={() =>
                      setVisibleLayers((prev) => ({ ...prev, [l.key]: !prev[l.key] }))
                    }
                    className="accent-white"
                  />
                </label>
              ))}
            </div>

            <div className="mt-3 border-t border-mono-border pt-2.5">
              <label className="block font-mono text-[10px] uppercase text-mono-muted">
                Filter Facility Type
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="mt-1 h-7 w-full rounded border border-mono-border bg-mono-black px-2 text-xs text-mono-text outline-none focus:border-mono-grey"
              >
                <option value="all">All Facilities (15)</option>
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Map Legend */}
        <div className="absolute bottom-8 left-3 z-[400] hidden sm:block rounded border border-mono-border bg-mono-secondary/95 px-2.5 py-1.5 backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-2.5 text-[10px]">
            <span className="font-mono uppercase text-mono-white">Density:</span>
            <span className="flex items-center gap-1 text-mono-text">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Low
            </span>
            <span className="flex items-center gap-1 text-mono-text">
              <span className="h-2 w-2 rounded-full bg-yellow-500" /> Mod
            </span>
            <span className="flex items-center gap-1 text-mono-text">
              <span className="h-2 w-2 rounded-full bg-orange-500" /> High
            </span>
            <span className="flex items-center gap-1 text-mono-text">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Crit
            </span>
            <span className="border-l border-mono-border pl-2 font-mono text-mono-grey">
              ORIGINAL COLOR MAP • SIMULATED OVERLAYS
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
