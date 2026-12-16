'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Presentation,
  StickyNote,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch, getApiBase, getStoredToken } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { getChartPalette } from '@/lib/chartTheme';
import { SimulatedTag } from '@/components/ui/Badges';
import type { PresentationSnapshot } from '@/types';

export default function ExecutiveDeckPage() {
  const { resolvedTheme } = useCommand();
  const palette = getChartPalette(resolvedTheme);

  const [data, setData] = useState<PresentationSnapshot | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloading, setDownloading] = useState<'pptx' | 'pdf' | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiFetch<PresentationSnapshot>('/presentation/data')
      .then(setData)
      .catch(() => {});
  }, []);

  const totalSlides = data?.slides.length ?? 12;

  const goPrev = useCallback(() => {
    setActiveIdx((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setActiveIdx((i) => Math.min(totalSlides - 1, i + 1));
  }, [totalSlides]);

  const toggleFullscreen = useCallback(() => {
    if (!deckRef.current) return;
    if (!document.fullscreenElement) {
      deckRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [goNext, goPrev, toggleFullscreen]);

  const triggerDownload = async (format: 'pptx' | 'pdf') => {
    setDownloading(format);
    try {
      const token = getStoredToken();
      const base = format === 'pptx' || format === 'pdf' ? '/api' : getApiBase();
      const res = await fetch(`${base}/presentation/${format}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Kumbh360-Executive-Deck-2027.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(null);
    }
  };

  if (!data) {
    return (
      <div className="enterprise-card flex h-96 items-center justify-center rounded-md">
        <span className="font-mono text-xs uppercase tracking-widest text-mono-grey">
          Synthesizing 12-Slide PostgreSQL Executive Deck...
        </span>
      </div>
    );
  }

  const currentSlide = data.slides[activeIdx] || data.slides[0];
  const m = data.metrics;

  const renderSlideBody = (slideNumber: number) => {
    switch (slideNumber) {
      case 1:
        return (
          <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-md border border-mono-border bg-mono-card p-5 lg:col-span-7">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-mono-grey">MISSION MANDATE</div>
                <h3 className="mt-2 text-lg font-semibold text-mono-white">
                  Integrated Command and Control Centre (ICCC) for Simhastha 2027
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-mono-grey">
                  Unifying crowd telemetry, Dual-Engine GIS mapping, 16 public service categories, CITILINC
                  transit corridors, National 108/112 medical care, and citizen incident dispatch under strict zero-fabrication governance.
                </p>
              </div>
              <div className="rounded border border-mono-border bg-mono-surface p-3 font-mono text-[11px] text-mono-grey">
                PRIVACY RULE: Aggregate crowd analytics only — zero facial recognition or individual tracking.
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              {[
                ['Est. Crowd (Sim)', m.totalEstimatedPopulation.toLocaleString('en-IN')],
                ['Monitored Zones', `${m.monitoredZonesCount} (${m.criticalZonesCount} critical)`],
                ['Facilities Seeded', `${m.facilitiesCount} / 16 types`],
                ['DB & Adapters', `${m.tableCount} tables · ${m.adapterCount} feeds`],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col justify-between rounded-md border border-mono-border bg-mono-card p-3.5">
                  <span className="font-mono text-[10px] uppercase text-mono-grey">{k}</span>
                  <span className="font-mono text-lg font-semibold text-mono-white">{v}</span>
                </div>
              ))}
            </div>
          </div>
        );

      case 2:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-md border border-red-500/40 bg-mono-card p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-red-400">Operational Challenge</div>
              <ul className="mt-3 space-y-2 text-xs text-mono-grey">
                <li>• Multi-million Shahi Snan crowd surges across Ramkund, Panchavati, Tapovan & Trimbakeshwar.</li>
                <li>• Fragmented agency silos slowing emergency and medical dispatch.</li>
                <li>• Stale informal directories causing pilgrim confusion.</li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-500/40 bg-mono-card p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-emerald-400">Kumbh 360 Solution</div>
              <ul className="mt-3 space-y-2 text-xs text-mono-grey">
                <li>• Unified live GIS command map with 16 toggleable facility layers & zone density polygons.</li>
                <li>• Configurable occupancy thresholds broadcasting real-time alerts.</li>
                <li>• Citizen/Volunteer incident queue wired directly into Security Admin triage.</li>
              </ul>
            </div>
            <div className="rounded-md border border-amber-500/40 bg-mono-card p-4">
              <div className="font-mono text-[10px] font-semibold uppercase text-amber-400">Zero Fabrication Policy</div>
              <ul className="mt-3 space-y-2 text-xs text-mono-grey">
                <li>• Explicit DEMO MODE / SIMULATED badges on all prototype telemetry.</li>
                <li>• Never invents phone numbers, hospital bed counts, bus ETAs, or lodging tariffs.</li>
                <li>• Morning White / Night Obsidian adaptive control room themes.</li>
              </ul>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="grid h-full grid-cols-1 gap-3 md:grid-cols-2">
            {[
              ['Tier 1 · Presentation & Dual-Engine GIS', 'Next.js App Router, TypeScript, Tailwind CSS, Leaflet Original, MapLibre GL JS (WebGL), Google Maps Platform, Recharts & ⌘K Search.'],
              ['Tier 2 · Backend API, WebSocket & Export', 'Node.js + Express REST APIs, /ws telemetry stream, Firebase Auth readiness, 7-role RBAC & PptxGenJS + PDFKit export pipeline.'],
              [`Tier 3 · ${m.tableCount}-Table Persistence`, 'Cloud SQL PostgreSQL + PostGIS GeoJSON schemas with local SQLite & Vercel serverless API fallback parity.'],
              [`Tier 4 · ${m.adapterCount} Pluggable External Adapters`, 'CITILINC GTFS/GPS, Maharashtra 108/HMIS, Verified Lodging, Nashik Police 112, OSM Overpass & Crowd Density Sensors.'],
            ].map(([title, desc]) => (
              <div key={title} className="rounded-md border border-mono-border bg-mono-card p-4">
                <div className="font-mono text-xs font-semibold text-mono-white">{title}</div>
                <p className="mt-2 text-xs leading-relaxed text-mono-grey">{desc}</p>
              </div>
            ))}
          </div>
        );

      case 4:
        return (
          <div className="flex h-full flex-col gap-3">
            <div className="grid grid-cols-4 gap-2">
              {[
                ['Total Crowd (Sim)', m.totalEstimatedPopulation.toLocaleString('en-IN')],
                ['Total Capacity', m.totalZoneCapacity.toLocaleString('en-IN')],
                ['Active Alerts', String(m.activeAlertsCount)],
                ['Open Incidents', String(m.openIncidentsCount)],
              ].map(([k, v]) => (
                <div key={k} className="rounded border border-mono-border bg-mono-card p-2.5">
                  <div className="font-mono text-[9px] uppercase text-mono-grey">{k}</div>
                  <div className="font-mono text-base font-semibold text-mono-white">{v}</div>
                </div>
              ))}
            </div>
            <div className="min-h-[210px] flex-1 rounded border border-mono-border bg-mono-card p-3">
              <div className="mb-1 font-mono text-[10px] uppercase text-mono-grey">
                Live Database Telemetry · Zone Estimated Population vs Capacity
              </div>
              <ResponsiveContainer width="100%" height={195}>
                <BarChart data={data.zonesChart.slice(0, 6)}>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} />
                  <XAxis dataKey="code" stroke={palette.axis} fontSize={10} />
                  <YAxis stroke={palette.axis} fontSize={10} />
                  <Tooltip contentStyle={palette.tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '10px', color: palette.axis }} />
                  <Bar dataKey="estimatedPopulation" name="Est. Population" fill={palette.primaryStroke} radius={[2, 2, 0, 0]} />
                  <Bar dataKey="capacity" name="Capacity" fill={palette.barMuted} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Engine A · Leaflet + MapLibre</div>
              <p className="mt-2 text-xs text-mono-grey">
                Full-color OpenStreetMap / Satellite / Terrain canvas by default, paired with optional MapLibre GL JS WebGL 16-category filtering, zone polygons, and crowd heatmaps.
              </p>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Engine B · Google Maps Platform</div>
              <p className="mt-2 text-xs text-mono-grey">
                Native @vis.gl/react-google-maps integration ready for billing API keys, with zero-crash fallback and direct external turn-by-turn navigation handoff.
              </p>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Synchronized Global Search (⌘K)</div>
              <p className="mt-2 text-xs text-mono-grey">
                Cross-entity search across zones, all 16 facility categories, CITILINC transit stops, and incidents with semantic synonym expansion & Haversine distance ranking.
              </p>
            </div>
          </div>
        );

      case 6:
        return (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {data.categoryCounts.map((c) => (
              <div key={c.id} className="rounded border border-mono-border bg-mono-card p-2.5">
                <div className="truncate text-[11px] font-semibold text-mono-white">{c.label}</div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-mono-grey">
                  <span className="uppercase">{c.group}</span>
                  <span className="text-mono-white">
                    {c.count} ({c.verifiedCount} ver)
                  </span>
                </div>
              </div>
            ))}
          </div>
        );

      case 7:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">CITILINC Public Transit Capabilities</div>
              <ul className="mt-2 space-y-2 text-xs text-mono-grey">
                <li>• Seeded Transit Assets: {m.citilincStopsCount} Bus Stops · {m.citilincRoutesCount} Shuttle Routes.</li>
                <li>• GPS Browser Nearest-Stop locator ranks bays by walking/driving proximity.</li>
                <li>• Interactive Stop Sequence corridors linking Nashik Road Station, Panchavati Nimani & Trimbakeshwar.</li>
                <li>• Admin Stop & Route registration console ready for static GTFS feeds.</li>
              </ul>
            </div>
            <div className="rounded-md border border-emerald-500/40 bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-emerald-400">Official Verified CITILINC Channels</div>
              <ul className="mt-2 space-y-2 text-xs text-mono-grey">
                <li>• Official Municipal Portal: https://citilinc.nmc.gov.in/</li>
                <li>• Verified Android & iOS NMPML links surfaced directly for commuters.</li>
                <li>• Strict Honesty Rule: Live bus ETAs stay labeled &quot;GTFS-RT / GPS Feed Pending&quot; until live municipal feeds connect.</li>
              </ul>
            </div>
          </div>
        );

      case 8:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-md border border-red-500/40 bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-red-400">Medical & Trauma (108 / 112)</div>
              <p className="mt-2 text-xs text-mono-grey">
                Nearest Emergency Care strip, 6 care filters (Emergency, General, Govt, Private, Medical Camps, Ambulance Points) — zero invented bed counts.
              </p>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Audited Accommodation</div>
              <p className="mt-2 text-xs text-mono-grey">
                Hotels, Guesthouses, Lodges & Pilgrim Dharamshalas with zone, price-band, and 2/5/15 km proximity filters without synthetic tariffs.
              </p>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Pilgrim Dining & Bhojanalayas</div>
              <p className="mt-2 text-xs text-mono-grey">
                Dietary tagging (Pure Veg / Veg & Non-Veg), cuisine search, Budget / Family / Near-Ghat filters & verified hours.
              </p>
            </div>
          </div>
        );

      case 9:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">6 Security Filters & Helplines</div>
              <ul className="mt-2 space-y-1.5 text-xs text-mono-grey">
                <li>• Police Stations & Sector Jurisdictions (112)</li>
                <li>• Temporary Kumbh Police Posts</li>
                <li>• Pilgrim Assistance Booths</li>
                <li>• Women Assistance Desks (1091)</li>
                <li>• Traffic Police & Diversion Checkpoints</li>
                <li>• Fire Stations (101) & Emergency Control Rooms</li>
              </ul>
            </div>
            <div className="rounded-md border border-amber-500/40 bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-amber-400">
                Citizen Incident Queue ({m.citizenReportsCount} Active Reports)
              </div>
              <p className="mt-2 text-xs leading-relaxed text-mono-grey">
                4-stage lifecycle: Citizen/Volunteer submits hazard or missing-person alert → Routed directly to Security Admin queue → Triaged & unit dispatched → Resolved with audit trail.
              </p>
            </div>
          </div>
        );

      case 10:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Facility Admin Operations</div>
              <ul className="mt-2 space-y-1.5 text-xs text-mono-grey">
                <li>• Full CRUD & Verification approval workflow across all 16 facility categories.</li>
                <li>• RFC-4180 CSV Bulk Importer with 30m spatial & name duplicate rejection.</li>
                <li>• Filtered CSV export + Live OpenStreetMap Overpass API geospatial sync.</li>
              </ul>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">7-Role Domain-Scoped RBAC</div>
              <div className="mt-2 space-y-1 text-[11px] text-mono-grey">
                {data.roles.map((r) => (
                  <div key={r.id}>
                    <span className="font-mono font-semibold text-mono-white">{r.name}:</span> {r.scope}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 11:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">
                {data.postgresTables.length} Cloud SQL PostgreSQL Tables
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[10px] text-mono-grey">
                {data.postgresTables.map((t) => (
                  <div key={t.name} className="truncate">
                    • {t.name}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">6 Pluggable External Adapters</div>
              <div className="mt-2 space-y-1.5 text-[11px] text-mono-grey">
                {data.adapters.map((a) => (
                  <div key={a.id} className="flex items-center justify-between border-b border-mono-border/50 pb-1">
                    <span className="truncate pr-2 text-mono-white">{a.name}</span>
                    <span className="font-mono text-[10px] text-amber-400">{a.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-emerald-500/40 bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-emerald-400">Verification & Engineering Quality</div>
              <ul className="mt-2 space-y-2 text-xs text-mono-grey">
                <li>• Express REST + RBAC + CSV + PPTX + Vector PDF automated test suite.</li>
                <li>• Strict TypeScript compilation (`tsc --noEmit`) + Next.js App Router production build.</li>
                <li>• Self-contained Vercel production parity at https://kumbh360.vercel.app.</li>
              </ul>
            </div>
            <div className="rounded-md border border-mono-border bg-mono-card p-4">
              <div className="font-mono text-xs font-semibold text-mono-white">Simhastha 2027 Deployment Roadmap</div>
              <ul className="mt-2 space-y-2 text-xs text-mono-grey">
                <li>• Phase 1 (Complete): Unified GIS Command, 16 Directories & Executive Deck.</li>
                <li>• Phase 2 (Integration): Connect NMC CITILINC GTFS-RT, 108 HMIS & Police 112 feeds.</li>
                <li>• Phase 3 (Operations): Multi-agency Shahi Snan live crowd command & incident ops.</li>
              </ul>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Presentation className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">Executive Presentation Studio</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            12-Slide Simhastha 2027 Widescreen Deck (16:9) · Live Database Metrics · Editable PPTX & Vector PDF Export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNotes((s) => !s)}
            className="flex items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
          >
            <StickyNote className="h-3.5 w-3.5" />
            {showNotes ? 'Hide Notes' : 'Show Notes'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex items-center gap-1.5 rounded border border-mono-border bg-mono-card px-3 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            Fullscreen (F)
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => triggerDownload('pptx')}
            className="flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black hover:opacity-90 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading === 'pptx' ? 'Generating PPTX...' : 'Export .PPTX'}
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => triggerDownload('pdf')}
            className="flex items-center gap-1.5 rounded border border-mono-white bg-mono-card px-3 py-1.5 text-xs font-medium text-mono-white hover:bg-mono-elevated disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {downloading === 'pdf' ? 'Generating PDF...' : 'Export Vector .PDF'}
          </button>
        </div>
      </div>

      <div ref={deckRef} className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Slide Outline */}
        <div className="enterprise-card rounded-md p-2 xl:col-span-3">
          <div className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-mono-grey">
            Deck Outline (12 Slides)
          </div>
          <div className="max-h-[500px] space-y-1 overflow-y-auto pr-1">
            {data.slides.map((s, idx) => (
              <button
                key={s.slideNumber}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`flex w-full items-start gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors ${
                  idx === activeIdx
                    ? 'bg-mono-white text-mono-black font-semibold'
                    : 'text-mono-grey hover:bg-mono-elevated hover:text-mono-white'
                }`}
              >
                <span className="font-mono text-[10px] opacity-75">{String(s.slideNumber).padStart(2, '0')}</span>
                <span className="line-clamp-2">{s.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 16:9 Stage */}
        <div className="space-y-3 xl:col-span-9">
          <div className="enterprise-card flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md p-5 sm:p-7">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-mono-grey">
                  {currentSlide.kicker}
                </div>
                <h2 className="mt-1 text-base font-semibold text-mono-white sm:text-xl">{currentSlide.title}</h2>
                <p className="text-xs text-mono-grey">{currentSlide.subtitle}</p>
              </div>
              <div className="hidden font-mono text-[10px] text-amber-400 sm:block">KUMBH 360 · DEMO MODE</div>
            </div>

            <div className="my-4 flex-1 overflow-y-auto">{renderSlideBody(currentSlide.slideNumber)}</div>

            <div className="flex items-center justify-between border-t border-mono-border pt-2.5 font-mono text-[10px] text-mono-grey">
              <span>Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={activeIdx === 0}
                  className="rounded border border-mono-border px-2 py-1 text-mono-white hover:bg-mono-elevated disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span>
                  {currentSlide.slideNumber} / {totalSlides}
                </span>
                <button
                  type="button"
                  onClick={goNext}
                  disabled={activeIdx === totalSlides - 1}
                  className="rounded border border-mono-border px-2 py-1 text-mono-white hover:bg-mono-elevated disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {showNotes && (
            <div className="enterprise-card rounded-md p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-mono-grey">
                Presenter Speaker Notes · Slide {currentSlide.slideNumber} (Use ← / → keys or F for fullscreen)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-mono-text">{currentSlide.speakerNotes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
