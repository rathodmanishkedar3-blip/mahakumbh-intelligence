import { Router } from 'express';
import PptxGenJS from 'pptxgenjs';
import PDFDocument from 'pdfkit';
import { getDb } from '../services/db.js';
import { FACILITY_CATEGORIES_16, POSTGRES_TABLES, RBAC_ROLES_7 } from '../db/schema.js';

const router = Router();

export interface PresentationSlidePayload {
  slideNumber: number;
  title: string;
  subtitle: string;
  kicker: string;
  speakerNotes: string;
}

export interface PresentationSnapshot {
  generatedAt: string;
  eventTitle: string;
  platformTitle: string;
  demoMode: boolean;
  metrics: {
    totalEstimatedPopulation: number;
    totalZoneCapacity: number;
    monitoredZonesCount: number;
    criticalZonesCount: number;
    facilitiesCount: number;
    verifiedFacilitiesCount: number;
    citilincStopsCount: number;
    citilincRoutesCount: number;
    activeAlertsCount: number;
    openIncidentsCount: number;
    citizenReportsCount: number;
    adapterCount: number;
    tableCount: number;
    roleCount: number;
  };
  zonesChart: Array<{
    code: string;
    name: string;
    estimatedPopulation: number;
    capacity: number;
    occupancyPct: number;
    densityStatus: string;
  }>;
  categoryCounts: Array<{
    id: string;
    label: string;
    group: string;
    count: number;
    verifiedCount: number;
  }>;
  adapters: Array<{
    id: string;
    name: string;
    category: string;
    status: string;
    lastSyncAt: string | null;
  }>;
  roles: Array<{
    id: string;
    name: string;
    scope: string;
  }>;
  postgresTables: Array<{ name: string; domain: string }>;
  slides: PresentationSlidePayload[];
}

export function collectPresentationSnapshot(): PresentationSnapshot {
  const db = getDb();

  const zones = db
    .prepare(
      'SELECT code, name, capacity, current_population, occupancy_pct, density_status FROM zones ORDER BY current_population DESC',
    )
    .all() as Array<{
    code: string;
    name: string;
    capacity: number;
    current_population: number;
    occupancy_pct: number;
    density_status: string;
  }>;

  const facilities = db
    .prepare('SELECT category, verification_status FROM facilities')
    .all() as Array<{ category: string; verification_status: string }>;

  const stopsCount = (db.prepare('SELECT COUNT(*) as c FROM citilinc_stops').get() as { c: number }).c;
  const routesCount = (db.prepare('SELECT COUNT(*) as c FROM citilinc_routes').get() as { c: number }).c;
  const activeAlertsCount = (
    db.prepare("SELECT COUNT(*) as c FROM alerts WHERE status IN ('active', 'acknowledged')").get() as { c: number }
  ).c;
  const openIncidentsCount = (
    db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status != 'resolved'").get() as { c: number }
  ).c;
  const citizenReportsCount = (
    db.prepare('SELECT COUNT(*) as c FROM citizen_incident_reports').get() as { c: number }
  ).c;

  const adapters = db
    .prepare('SELECT id, name, domain, status, mode, last_sync_at FROM provider_adapters ORDER BY id ASC')
    .all() as Array<{
    id: string;
    name: string;
    domain: string;
    status: string;
    mode: string;
    last_sync_at: string | null;
  }>;

  const totalEstimatedPopulation = zones.reduce((s, z) => s + Number(z.current_population || 0), 0);
  const totalZoneCapacity = zones.reduce((s, z) => s + Number(z.capacity || 0), 0);
  const criticalZonesCount = zones.filter((z) => z.density_status === 'critical').length;
  const verifiedFacilitiesCount = facilities.filter((f) => String(f.verification_status).toLowerCase() === 'verified').length;

  const catCountMap = new Map<string, { count: number; verified: number }>();
  for (const f of facilities) {
    const prev = catCountMap.get(f.category) || { count: 0, verified: 0 };
    prev.count += 1;
    if (String(f.verification_status).toLowerCase() === 'verified') prev.verified += 1;
    catCountMap.set(f.category, prev);
  }

const CATEGORY_META: Record<string, { label: string; group: string }> = {
  citilinc_bus_stop: { label: 'CITILINC Bus Stops', group: 'Transit' },
  hospital: { label: 'Hospitals', group: 'Medical' },
  emergency_medical_centre: { label: 'Emergency Medical Centres', group: 'Medical' },
  guesthouse: { label: 'Guesthouses', group: 'Stay' },
  restaurant: { label: 'Restaurants', group: 'Dining' },
  hotel: { label: 'Hotels', group: 'Stay' },
  lodge_dharamshala: { label: 'Lodges & Dharamshalas', group: 'Stay' },
  police_station: { label: 'Police Stations', group: 'Security' },
  police_assistance_booth: { label: 'Police Assistance Booths', group: 'Security' },
  fire_station: { label: 'Fire Stations', group: 'Security' },
  parking: { label: 'Parking Facilities', group: 'Transit' },
  public_toilet: { label: 'Public Toilets', group: 'Civic' },
  drinking_water: { label: 'Drinking Water', group: 'Civic' },
  lost_and_found: { label: 'Lost & Found Centres', group: 'Support' },
  tourist_info: { label: 'Tourist Info Centres', group: 'Support' },
  control_room: { label: 'Emergency Control Rooms', group: 'Security' },
};

const ROLE_SCOPE_META: Record<string, { name: string; scope: string }> = {
  super_admin: { name: 'Super Admin', scope: 'Full platform governance, RBAC & audit' },
  infrastructure_admin: { name: 'Infrastructure Admin', scope: 'All 16 facilities, CSV bulk & OSM sync' },
  transport_admin: { name: 'Transport Admin', scope: 'CITILINC stops, shuttle routes & parking' },
  medical_admin: { name: 'Medical Admin', scope: 'Hospitals, emergency medical camps & 108/112' },
  accommodation_admin: { name: 'Accommodation Admin', scope: 'Hotels, guesthouses, lodges & dining' },
  security_admin: { name: 'Security Admin', scope: 'Police, fire, control rooms & citizen triage' },
  observer: { name: 'Read-Only Operator', scope: 'Live telemetry monitoring & analytics view' },
};

const TABLE_DOMAIN_MAP: Record<string, string> = {
  roles: 'Auth & RBAC',
  users: 'Auth & RBAC',
  audit_logs: 'Governance',
  system_settings: 'Governance',
  zones: 'GIS & Crowd',
  locations: 'GIS & Crowd',
  population_observations: 'Crowd Analytics',
  density_observations: 'Crowd Analytics',
  crowd_flow_observations: 'Crowd Analytics',
  alerts: 'Emergency',
  incidents: 'Emergency',
  facilities: '16-Category Infra',
  citilinc_stops: 'CITILINC',
  citilinc_routes: 'CITILINC',
  citilinc_route_stops: 'CITILINC',
  medical_facilities_meta: 'Medical',
  accommodation_meta: 'Stay',
  restaurant_meta: 'Dining',
  security_posts_meta: 'Security',
  citizen_incident_reports: 'Security',
  documents_intelligence: 'Analytics & Docs',
  provider_adapters: 'Adapters',
};

  const categoryCounts = FACILITY_CATEGORIES_16.map((id) => ({
    id,
    label: CATEGORY_META[id]?.label ?? id,
    group: CATEGORY_META[id]?.group ?? 'Facility',
    count: catCountMap.get(id)?.count ?? 0,
    verifiedCount: catCountMap.get(id)?.verified ?? 0,
  }));

  const slides: PresentationSlidePayload[] = [
    {
      slideNumber: 1,
      kicker: 'SLIDE 01 · EXECUTIVE COVER',
      title: 'Kumbh 360 — Integrated Crowd Intelligence & Mela Operations',
      subtitle: 'Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027 Command Platform',
      speakerNotes:
        'Introduce Kumbh 360 (Mahakumbh Intelligence) built for Simhastha 2027. Emphasize zero data fabrication and live PostgreSQL + dual-engine GIS telemetry.',
    },
    {
      slideNumber: 2,
      kicker: 'SLIDE 02 · CHALLENGE & MISSION',
      title: 'Multi-Corridor Crowd Surges & Unified Command',
      subtitle: 'Connecting Godavari Ghats, Trimbakeshwar & Municipal Infrastructure',
      speakerNotes:
        'Explain how fragmented departmental spreadsheets fail during Shahi Snan surges. Highlight aggregate-only crowd counting without facial recognition and transparent verification statuses.',
    },
    {
      slideNumber: 3,
      kicker: 'SLIDE 03 · SYSTEM ARCHITECTURE',
      title: 'Enterprise Stack & 20-Table Cloud SQL Schema',
      subtitle: 'React/Next.js + Dual-Engine GIS + Express/WebSocket + PostgreSQL/PostGIS',
      speakerNotes:
        'Walk through the 4 architecture tiers: Presentation & GIS Client, REST & WebSocket API with 7-Role RBAC, 20-table PostGIS-ready storage, and 6 pluggable provider adapters.',
    },
    {
      slideNumber: 4,
      kicker: 'SLIDE 04 · LIVE TELEMETRY & CHART',
      title: 'Live Crowd Occupancy vs. Zone Capacity',
      subtitle: 'Real-Time PostgreSQL Snapshot Across Monitored Sectors',
      speakerNotes:
        'Point to the live population vs. capacity chart populated directly from the database. All crowd figures are explicitly marked DEMO MODE / SIMULATED until official CCTV/IoT feeds connect.',
    },
    {
      slideNumber: 5,
      kicker: 'SLIDE 05 · DUAL-ENGINE GIS COMMAND MAP',
      title: 'Leaflet, MapLibre GL JS & Google Maps Platform',
      subtitle: '16 Independently Toggleable Layers, Polygons, Heatmaps & Global Search',
      speakerNotes:
        'Highlight full-color Leaflet default view alongside MapLibre WebGL clustering and Google Maps Platform toggle, plus ⌘K cross-entity Global Search with distance sorting.',
    },
    {
      slideNumber: 6,
      kicker: 'SLIDE 06 · 16 FACILITY CATEGORIES',
      title: 'Complete Pilgrim & Mela Infrastructure Directory',
      subtitle: 'Unified Schema, Provenance Verification & Live Site Counts',
      speakerNotes:
        'Review coverage across all 16 categories: CITILINC, Hospitals, Emergency Medical, Guesthouses, Restaurants, Hotels, Lodges/Dharamshalas, Police, Booths, Fire, Parking, Toilets, Drinking Water, Lost & Found, Tourist Info, and Control Rooms.',
    },
    {
      slideNumber: 7,
      kicker: 'SLIDE 07 · CITILINC PUBLIC TRANSIT',
      title: 'Nashik Municipal Bus Corridor & Shuttle Readiness',
      subtitle: 'GPS Nearest-Stop Discovery, Route Explorer & Official CITILINC Channels',
      speakerNotes:
        'Showcase route corridors linking Railway Station, Panchavati, CBS, Tapovan, and Trimbakeshwar, plus verified official links to citilinc.nmc.gov.in and Android/iOS apps.',
    },
    {
      slideNumber: 8,
      kicker: 'SLIDE 08 · MEDICAL, STAYS & DINING',
      title: 'Trauma Care, Audited Stays & Pilgrim Bhojanalayas',
      subtitle: 'India 108 / 112 Prominence, Verified Tariffs Only & Dietary Tagging',
      speakerNotes:
        'Explain zero-fabrication policy for hospitals (never inventing bed counts), accommodation (never inventing tariffs), and dining (Pure Veg vs Veg & Non-Veg dietary filtering).',
    },
    {
      slideNumber: 9,
      kicker: 'SLIDE 09 · POLICE, SECURITY & INCIDENTS',
      title: 'Security Operations & Citizen Incident Reporting Queue',
      subtitle: '6 Specialized Security Filters + 4-Step Transparent Triage Lifecycle',
      speakerNotes:
        'Cover Women Assistance Desks (1091), Fire (101), Police (112), and the public-to-admin Citizen/Volunteer report queue routed straight to Security Admins.',
    },
    {
      slideNumber: 10,
      kicker: 'SLIDE 10 · FACILITY ADMIN & 7-ROLE RBAC',
      title: 'Operational Governance, Bulk CSV, Overpass Sync & RBAC',
      subtitle: 'Domain-Scoped Administration & Immutable Security Audit Trail',
      speakerNotes:
        'Detail RFC-4180 CSV bulk importer with duplicate protection, OpenStreetMap Overpass sync, and 7 domain roles ready for Firebase Auth.',
    },
    {
      slideNumber: 11,
      kicker: 'SLIDE 11 · DATA SCHEMA & 6 ADAPTERS',
      title: '20 Normalized Tables & Pluggable External Connectors',
      subtitle: 'GTFS/GPS, Hospital HMIS, Booking APIs, Emergency 112, OSM Overpass & Sensors',
      speakerNotes:
        'Show how external connectors are decoupled behind adapter contracts so verified municipal feeds drop in cleanly before Simhastha 2027.',
    },
    {
      slideNumber: 12,
      kicker: 'SLIDE 12 · VERIFICATION & 2027 ROADMAP',
      title: 'Automated Verification & Simhastha 2027 Deployment Plan',
      subtitle: 'Phase 1 Pilot -> Phase 2 Agency Integration -> Phase 3 Live Mela Operations',
      speakerNotes:
        'Conclude with automated test coverage (backend Express/RBAC/export suite + Next.js production build) and the 3-phase rollout toward Nashik 2027.',
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    eventTitle: 'Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027',
    platformTitle: 'Kumbh 360 — Integrated Crowd Intelligence & Mela Operations',
    demoMode: true,
    metrics: {
      totalEstimatedPopulation,
      totalZoneCapacity,
      monitoredZonesCount: zones.length,
      criticalZonesCount,
      facilitiesCount: facilities.length,
      verifiedFacilitiesCount,
      citilincStopsCount: stopsCount,
      citilincRoutesCount: routesCount,
      activeAlertsCount,
      openIncidentsCount,
      citizenReportsCount,
      adapterCount: adapters.length,
      tableCount: POSTGRES_TABLES.length,
      roleCount: RBAC_ROLES_7.length,
    },
    zonesChart: zones.map((z) => ({
      code: z.code,
      name: z.name,
      estimatedPopulation: z.current_population,
      capacity: z.capacity,
      occupancyPct: Number(z.occupancy_pct.toFixed(1)),
      densityStatus: z.density_status,
    })),
    categoryCounts,
    adapters: adapters.map((a) => ({
      id: a.id,
      name: a.name,
      category: `${a.domain} (${a.mode})`,
      status: a.status,
      lastSyncAt: a.last_sync_at,
    })),
    roles: RBAC_ROLES_7.map((id) => ({
      id,
      name: ROLE_SCOPE_META[id]?.name ?? id,
      scope: ROLE_SCOPE_META[id]?.scope ?? 'Domain scoped access',
    })),
    postgresTables: POSTGRES_TABLES.map((name) => ({
      name,
      domain: TABLE_DOMAIN_MAP[name] ?? 'Core',
    })),
    slides,
  };
}

function formatNum(n: number): string {
  return n.toLocaleString('en-IN');
}

export async function generatePptxBuffer(snapshot: PresentationSnapshot): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = 'Kumbh 360 Executive Deck — Simhastha 2027';
  pptx.subject = 'Integrated Crowd Intelligence & Mela Operations Platform';
  pptx.author = 'Kumbh 360 Command Engineering';

  const C_BG = '080808';
  const C_CARD = '171717';
  const C_BORDER = '303030';
  const C_WHITE = 'FFFFFF';
  const C_MUTED = 'A0A0A0';
  const C_DIM = '707070';
  const C_GREEN = '10B981';
  const C_AMBER = 'F59E0B';
  const C_RED = 'EF4444';

  const addFrame = (slide: PptxGenJS.Slide, meta: PresentationSlidePayload) => {
    slide.background = { color: C_BG };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.45,
      y: 0.35,
      w: 12.43,
      h: 0.02,
      fill: { color: C_BORDER },
    });
    slide.addText(meta.kicker, {
      x: 0.45,
      y: 0.44,
      w: 8.5,
      h: 0.25,
      fontSize: 9,
      bold: true,
      color: C_MUTED,
      fontFace: 'Consolas',
    });
    slide.addText(`KUMBH 360 · DEMO MODE`, {
      x: 9.8,
      y: 0.44,
      w: 3.08,
      h: 0.25,
      align: 'right',
      fontSize: 9,
      bold: true,
      color: C_AMBER,
      fontFace: 'Consolas',
    });
    slide.addText(meta.title, {
      x: 0.45,
      y: 0.72,
      w: 12.43,
      h: 0.42,
      fontSize: 22,
      bold: true,
      color: C_WHITE,
      fontFace: 'Calibri',
    });
    slide.addText(meta.subtitle, {
      x: 0.45,
      y: 1.14,
      w: 12.43,
      h: 0.28,
      fontSize: 11,
      color: C_MUTED,
      fontFace: 'Calibri',
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.45,
      y: 6.98,
      w: 12.43,
      h: 0.015,
      fill: { color: C_BORDER },
    });
    slide.addText(`Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027 · Snapshot ${snapshot.generatedAt.slice(0, 19)}Z`, {
      x: 0.45,
      y: 7.05,
      w: 9.5,
      h: 0.25,
      fontSize: 8.5,
      color: C_DIM,
      fontFace: 'Calibri',
    });
    slide.addText(`${meta.slideNumber} / 12`, {
      x: 11.4,
      y: 7.05,
      w: 1.48,
      h: 0.25,
      align: 'right',
      fontSize: 8.5,
      bold: true,
      color: C_MUTED,
      fontFace: 'Consolas',
    });
    slide.addNotes(meta.speakerNotes);
  };

  const addBox = (
    slide: PptxGenJS.Slide,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    body: string,
    accentHex = C_BORDER,
  ) => {
    slide.addShape(pptx.ShapeType.rect, {
      x,
      y,
      w,
      h,
      fill: { color: C_CARD },
      line: { color: accentHex, width: 1 },
    });
    slide.addText(title, {
      x: x + 0.16,
      y: y + 0.12,
      w: w - 0.32,
      h: 0.28,
      fontSize: 11,
      bold: true,
      color: C_WHITE,
      fontFace: 'Calibri',
    });
    slide.addText(body, {
      x: x + 0.16,
      y: y + 0.44,
      w: w - 0.32,
      h: h - 0.54,
      fontSize: 10,
      color: C_MUTED,
      valign: 'top',
      fontFace: 'Calibri',
    });
  };

  const m = snapshot.metrics;

  // Slide 1: Cover
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[0]);
    addBox(
      s,
      0.45,
      1.65,
      7.6,
      3.3,
      'MISSION STATEMENT',
      'Unified Integrated Command and Control Centre (ICCC) platform engineered for the Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027.\n\nCombines real-time crowd telemetry, dual-engine GIS mapping, 16 pilgrim service categories, CITILINC public transit readiness, and zero-fabrication governance.',
      '404040',
    );
    const kpis: Array<[string, string]> = [
      ['ESTIMATED CROWD (SIM)', formatNum(m.totalEstimatedPopulation)],
      ['MONITORED ZONES', `${m.monitoredZonesCount} (${m.criticalZonesCount} critical)`],
      ['FACILITY DIRECTORY', `${m.facilitiesCount} sites / 16 categories`],
      ['POSTGRESQL & ADAPTERS', `${m.tableCount} tables · ${m.adapterCount} adapters`],
    ];
    kpis.forEach(([label, val], idx) => {
      const y = 1.65 + idx * 0.85;
      addBox(s, 8.25, y, 4.63, 0.74, label, val);
    });
    addBox(
      s,
      0.45,
      5.15,
      12.43,
      1.55,
      'DATA INTEGRITY & PRIVACY COMMITMENT',
      'Aggregate crowd density telemetry only — no facial recognition or individual PII tracking. Phone numbers, bed counts, live ETAs, and tariffs are never fabricated and remain explicitly tagged with provenance.',
    );
  }

  // Slide 2: Challenge & Mission
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[1]);
    addBox(
      s,
      0.45,
      1.65,
      4.0,
      4.9,
      'OPERATIONAL CHALLENGES',
      '• Multi-million Shahi Snan pilgrim peaks across Ramkund, Panchavati, Tapovan & Trimbakeshwar.\n\n• Fragmented agency silos across police, medical 108, municipal transit, and camp operations.\n\n• Stale or unverified static directories creating commuter confusion.',
      C_RED,
    );
    addBox(
      s,
      4.68,
      1.65,
      4.0,
      4.9,
      'KUMBH 360 SOLUTION',
      '• Single spatial command picture linking zones, crowd corridors, incidents, and all 16 facility layers.\n\n• Live occupancy threshold engine recalculating zone criticality and broadcasting via WebSocket.\n\n• Citizen/Volunteer incident reporting feeding Security Admin queues.',
      C_GREEN,
    );
    addBox(
      s,
      8.9,
      1.65,
      3.98,
      4.9,
      'PROVENANCE STANDARD',
      '• Every simulated count carries DEMO MODE / SIMULATED badges.\n\n• Zero fabricated telephone contacts, bed availability, tariffs, or reviews.\n\n• Dual Morning White / Night Obsidian enterprise UI for 24x7 control room shifts.',
      C_AMBER,
    );
  }

  // Slide 3: System Architecture
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[2]);
    const tiers = [
      [
        'TIER 1 · PRESENTATION & GIS CLIENT',
        'Next.js App Router + TypeScript + Tailwind CSS\nLeaflet Full-Color + MapLibre GL JS + Google Maps Platform\nRecharts Telemetry + Global Search (⌘K) + 12-Slide Deck Studio',
      ],
      [
        'TIER 2 · API, REAL-TIME & AUTH ENGINE',
        'Node.js + Express REST APIs + WebSocket (/ws) Live Broadcast\nFirebase Auth Readiness + 7-Role Domain-Scoped RBAC Middleware\nServer-Side PPTX (PptxGenJS) & Vector PDF (PDFKit) Pipeline',
      ],
      [
        'TIER 3 · PERSISTENCE LAYER (20 TABLES)',
        'Cloud SQL PostgreSQL + PostGIS GeoJSON/Spatial Columns\nSQLite Runtime Mirror & Vercel Serverless Store Parity\nImmutable Audit Logs & Document Intelligence Metadata',
      ],
      [
        'TIER 4 · 6 EXTERNAL PLUGGABLE ADAPTERS',
        'CITILINC GTFS/GPS · Hospital HMIS · Verified Booking Feeds\nEmergency 112/108 Dispatch · OSM Overpass Sync · CCTV/IoT Counters',
      ],
    ];
    tiers.forEach(([t, b], i) => {
      addBox(s, 0.45, 1.62 + i * 1.3, 12.43, 1.15, t, b);
    });
  }

  // Slide 4: Live Metrics & Native Chart
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[3]);
    const strip = [
      ['TOTAL EST. CROWD', formatNum(m.totalEstimatedPopulation)],
      ['TOTAL CAPACITY', formatNum(m.totalZoneCapacity)],
      ['ACTIVE ALERTS', String(m.activeAlertsCount)],
      ['OPEN INCIDENTS', String(m.openIncidentsCount)],
    ];
    strip.forEach(([lbl, v], i) => {
      addBox(s, 0.45 + i * 3.15, 1.6, 2.98, 0.9, lbl, v);
    });

    const chartZones = snapshot.zonesChart.slice(0, 6);
    s.addShape(pptx.ShapeType.rect, {
      x: 0.45,
      y: 2.68,
      w: 12.43,
      h: 4.1,
      fill: { color: C_CARD },
      line: { color: C_BORDER, width: 1 },
    });
    s.addText('ZONE POPULATION VS. CAPACITY (LIVE DATABASE TELEMETRY)', {
      x: 0.65,
      y: 2.8,
      w: 9.0,
      h: 0.25,
      fontSize: 10,
      bold: true,
      color: C_WHITE,
      fontFace: 'Consolas',
    });
    s.addChart(
      pptx.ChartType.bar,
      [
        {
          name: 'Estimated Population',
          labels: chartZones.map((z) => z.code),
          values: chartZones.map((z) => z.estimatedPopulation),
        },
        {
          name: 'Zone Capacity',
          labels: chartZones.map((z) => z.code),
          values: chartZones.map((z) => z.capacity),
        },
      ],
      {
        x: 0.65,
        y: 3.12,
        w: 12.0,
        h: 3.5,
        barDir: 'col',
        barGrouping: 'clustered',
        chartColors: ['FFFFFF', '525252'],
        catAxisLabelColor: 'A0A0A0',
        valAxisLabelColor: 'A0A0A0',
        catAxisLineShow: true,
        valGridLine: { color: '2B2B2B', size: 0.5 },
        showLegend: true,
        legendPos: 't',
        legendColor: 'E5E5E5',
        catAxisLabelFontSize: 9,
        valAxisLabelFontSize: 9,
      },
    );
  }

  // Slide 5: Dual-Engine GIS
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[4]);
    addBox(
      s,
      0.45,
      1.65,
      3.95,
      4.9,
      'ENGINE A · LEAFLET + MAPLIBRE GL',
      '• Default original-color Leaflet OpenStreetMap / Satellite / Terrain canvas.\n\n• Optional MapLibre GL JS WebGL vector acceleration for high-density 16-layer rendering.\n\n• GeoJSON zone polygons colored by live density threshold + heatmap overlay.',
    );
    addBox(
      s,
      4.69,
      1.65,
      3.95,
      4.9,
      'ENGINE B · GOOGLE MAPS PLATFORM',
      '• Integrated via @vis.gl/react-google-maps when API key is provisioned.\n\n• Graceful enterprise fallback with zero silent crash when billing key is unconfigured.\n\n• Unified marker click-to-inspect drawer and external Google Maps / OSM directions.',
    );
    addBox(
      s,
      8.93,
      1.65,
      3.95,
      4.9,
      'GLOBAL SEARCH & GPS PROXIMITY',
      '• ⌘K command search + dedicated split-screen GIS search view.\n\n• Cross-entity matching across zones, 16 facility categories, CITILINC stops, and incidents.\n\n• Semantic query expansion (e.g., "trauma", "ambulance", "stay", "bus") + Haversine distance sorting.',
    );
  }

  // Slide 6: 16 Facility Categories
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[5]);
    snapshot.categoryCounts.forEach((c, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = 0.45 + col * 3.15;
      const y = 1.65 + row * 1.28;
      addBox(
        s,
        x,
        y,
        2.98,
        1.14,
        c.label.toUpperCase(),
        `Group: ${c.group}\nSites: ${c.count} (${c.verifiedCount} verified)`,
      );
    });
  }

  // Slide 7: CITILINC
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[6]);
    addBox(
      s,
      0.45,
      1.65,
      6.05,
      4.9,
      'COMMUTER & TRANSIT CAPABILITIES',
      `• Seeded CITILINC Stops: ${m.citilincStopsCount} · Shuttle Corridors: ${m.citilincRoutesCount}\n\n• GPS browser nearest-stop locator (Haversine radius ranking)\n\n• Stop sequence explorer linking Nashik Road Railway Station, CBS, Panchavati, Ramkund, Tapovan & Trimbakeshwar\n\n• Admin Stop & Route registration forms with live Overpass sync readiness.`,
    );
    addBox(
      s,
      6.83,
      1.65,
      6.05,
      4.9,
      'OFFICIAL VERIFIED CITILINC CHANNELS',
      '• Official Web Portal: https://citilinc.nmc.gov.in/\n\n• Android & iOS Mobile Apps linked transparently from the Transport console\n\n• Honesty Rule: Live bus ETAs remain marked "GTFS-RT / GPS Feed Pending" until municipal AVL feed integration is authorized.',
      C_GREEN,
    );
  }

  // Slide 8: Medical, Stays & Dining
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[7]);
    addBox(
      s,
      0.45,
      1.65,
      3.95,
      4.9,
      'HOSPITALS & TRAUMA (108 / 112)',
      '• Nearest Emergency Care strip with instant walk/drive handoff.\n\n• 6 filters: Emergency, General, Government, Private, Medical Camps, Ambulance Points.\n\n• Never invents live ICU/bed counts.',
      C_RED,
    );
    addBox(
      s,
      4.69,
      1.65,
      3.95,
      4.9,
      'ACCOMMODATION DIRECTORY',
      '• Hotels, Guesthouses, Lodges & Pilgrim Dharamshalas.\n\n• Category, zone, budget band & 2/5/15 km proximity radius filters.\n\n• Shows official tariff status honestly without fabricated nightly rates.',
    );
    addBox(
      s,
      8.93,
      1.65,
      3.95,
      4.9,
      'PILGRIM DINING & BHOJANALAYA',
      '• Pure Veg vs. Veg & Non-Veg dietary classification.\n\n• Cuisine search plus Budget, Family & Near-Ghat quick filters.\n\n• Operating hours & external map navigation handoff.',
    );
  }

  // Slide 9: Police & Citizen Incidents
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[8]);
    addBox(
      s,
      0.45,
      1.65,
      5.95,
      4.9,
      '6 SECURITY INFRASTRUCTURE FILTERS',
      '• Police Stations & Jurisdiction Hubs\n• Temporary Kumbh Police Posts\n• Police Assistance Booths\n• Women Assistance Desks (Helpline 1091)\n• Traffic Police & Diversion Checkpoints\n• Fire Stations (101) & Control Rooms (112)',
    );
    addBox(
      s,
      6.73,
      1.65,
      6.15,
      4.9,
      'CITIZEN & VOLUNTEER INCIDENT QUEUE',
      `Active Reports in Queue: ${m.citizenReportsCount}\n\n1. Citizen/Volunteer submits hazard, crowding, lost person or medical report\n2. Automatic queue routing to Security Admin\n3. Security Admin verifies & converts to official Mela Incident\n4. Live status & resolution feedback`,
      C_AMBER,
    );
  }

  // Slide 10: Admin & 7-Role RBAC
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[9]);
    addBox(
      s,
      0.45,
      1.65,
      5.95,
      4.9,
      'FACILITY ADMIN LIFECYCLE',
      '• Full CRUD across all 16 facility categories\n• Pending -> Verified / Rejected provenance workflow\n• RFC-4180 CSV Bulk Importer with 30m spatial & name duplicate protection\n• Filtered CSV Export + Live OSM Overpass sync trigger',
    );
    const roleLines = snapshot.roles.map((r) => `• ${r.name} (${r.id}): ${r.scope}`).join('\n');
    addBox(s, 6.73, 1.65, 6.15, 4.9, '7-ROLE DOMAIN RBAC MATRIX', roleLines);
  }

  // Slide 11: Schema & Adapters
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[10]);
    const tableLines = snapshot.postgresTables
      .slice(0, 12)
      .map((t) => `• ${t.name} [${t.domain}]`)
      .join('\n');
    const tableLines2 = snapshot.postgresTables
      .slice(12)
      .map((t) => `• ${t.name} [${t.domain}]`)
      .join('\n');
    addBox(s, 0.45, 1.65, 3.85, 4.9, 'POSTGRES TABLES (1–12)', tableLines);
    addBox(s, 4.48, 1.65, 3.85, 4.9, `POSTGRES TABLES (13–${snapshot.postgresTables.length})`, tableLines2);
    const adapterLines = snapshot.adapters
      .map((a) => `• ${a.name} (${a.category})\n  Status: ${a.status}`)
      .join('\n');
    addBox(s, 8.51, 1.65, 4.37, 4.9, '6 PLUGGABLE EXTERNAL ADAPTERS', adapterLines);
  }

  // Slide 12: Testing & Roadmap
  {
    const s = pptx.addSlide();
    addFrame(s, snapshot.slides[11]);
    addBox(
      s,
      0.45,
      1.65,
      5.95,
      4.9,
      'AUTOMATED VERIFICATION COVERAGE',
      '• Express + SQLite REST & RBAC test suite (auth, zones, facilities CRUD/CSV, CITILINC, citizen reports, search, docs, PPTX/PDF export)\n• Next.js App Router production build + strict TypeScript compilation\n• End-to-end Vercel serverless API fallback parity',
      C_GREEN,
    );
    addBox(
      s,
      6.73,
      1.65,
      6.15,
      4.9,
      'SIMHASTHA 2027 DEPLOYMENT ROADMAP',
      '• Phase 1 (Ready): Kumbh 360 prototype, 16 directories, GIS & Executive Deck\n• Phase 2 (Q3 2026): Connect NMC CITILINC GTFS-RT, HMIS 108 & Cloud SQL PostGIS\n• Phase 3 (2027): Edge crowd camera analytics & full multi-agency Shahi Snan command',
    );
  }

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

export function generatePdfBuffer(snapshot: PresentationSnapshot): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [960, 540],
      margin: 0,
      autoFirstPage: false,
      info: {
        Title: 'Kumbh 360 Executive Deck — Simhastha 2027',
        Author: 'Kumbh 360 Command Engineering',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawHeaderFooter = (meta: PresentationSlidePayload) => {
      doc.addPage({ size: [960, 540], margin: 0 });
      doc.rect(0, 0, 960, 540).fill('#080808');
      doc.moveTo(32, 26).lineTo(928, 26).lineWidth(0.75).stroke('#303030');
      doc.font('Courier-Bold').fontSize(8.5).fillColor('#A0A0A0').text(meta.kicker, 32, 32);
      doc.fillColor('#F59E0B').text('KUMBH 360 · DEMO MODE', 720, 32, { width: 208, align: 'right' });
      doc.font('Helvetica-Bold').fontSize(19).fillColor('#FFFFFF').text(meta.title, 32, 50, { width: 896 });
      doc.font('Helvetica').fontSize(10).fillColor('#A0A0A0').text(meta.subtitle, 32, 76, { width: 896 });
      doc.moveTo(32, 504).lineTo(928, 504).lineWidth(0.75).stroke('#303030');
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#707070')
        .text(`Nashik–Trimbakeshwar Simhastha 2027 · Generated ${snapshot.generatedAt.slice(0, 19)}Z`, 32, 512);
      doc.font('Courier-Bold').fontSize(8.5).fillColor('#A0A0A0').text(`${meta.slideNumber} / 12`, 820, 512, {
        width: 108,
        align: 'right',
      });
    };

    const drawCard = (x: number, y: number, w: number, h: number, heading: string, body: string, border = '#303030') => {
      doc.rect(x, y, w, h).fillAndStroke('#171717', border);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF').text(heading, x + 12, y + 10, { width: w - 24 });
      doc.font('Helvetica').fontSize(8.8).fillColor('#B0B0B0').text(body, x + 12, y + 28, {
        width: w - 24,
        height: h - 36,
        lineGap: 2,
      });
    };

    const m = snapshot.metrics;

    // 1
    drawHeaderFooter(snapshot.slides[0]);
    drawCard(
      32,
      110,
      540,
      240,
      'MISSION STATEMENT',
      'Unified Integrated Command and Control Centre (ICCC) platform engineered for Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027.\n\nUnifies GIS crowd telemetry, 16 public service directories, CITILINC transport, trauma/medical directory, and audit governance.',
      '#404040',
    );
    drawCard(588, 110, 340, 52, 'ESTIMATED CROWD (SIMULATED)', formatNum(m.totalEstimatedPopulation));
    drawCard(588, 172, 340, 52, 'MONITORED ZONES', `${m.monitoredZonesCount} zones (${m.criticalZonesCount} critical)`);
    drawCard(588, 234, 340, 52, 'FACILITIES SEEDED', `${m.facilitiesCount} across 16 categories`);
    drawCard(588, 296, 340, 54, 'DATABASE & ADAPTERS', `${m.tableCount} PostgreSQL tables · ${m.adapterCount} adapters`);
    drawCard(
      32,
      366,
      896,
      120,
      'DATA INTEGRITY & PRIVACY ARCHITECTURE',
      'Aggregate crowd density telemetry only (zero facial recognition or individual tracking). Phone contacts, bed availability, live ETAs, and lodging tariffs are never fabricated and surface explicit provenance tags.',
    );

    // 2
    drawHeaderFooter(snapshot.slides[1]);
    drawCard(
      32,
      110,
      286,
      376,
      'OPERATIONAL CHALLENGES',
      '• Multi-million pilgrim surges across Godavari Ghats & Trimbakeshwar.\n\n• Fragmented agency silos slowing incident dispatch.\n\n• Unverified informal listings confusing pilgrims.',
      '#EF4444',
    );
    drawCard(
      337,
      110,
      286,
      376,
      'KUMBH 360 SOLUTION',
      '• Unified GIS map with 16 toggleable facility layers & zone density polygons.\n\n• Dynamic occupancy threshold engine & WebSocket alert stream.\n\n• Public citizen reporting queue connected directly to Security Admins.',
      '#10B981',
    );
    drawCard(
      642,
      110,
      286,
      376,
      'ZERO FABRICATION',
      '• Clear DEMO MODE / SIMULATED DATA tagging.\n\n• No synthetic phone numbers, ICU bed counts, tariffs, or reviews.\n\n• Auto Day White / Night Obsidian command theme.',
      '#F59E0B',
    );

    // 3
    drawHeaderFooter(snapshot.slides[2]);
    drawCard(32, 110, 896, 84, 'TIER 1 · PRESENTATION & GIS', 'Next.js App Router + TypeScript + Tailwind + Leaflet Full-Color / MapLibre GL JS / Google Maps Platform + Recharts + ⌘K Search');
    drawCard(32, 206, 896, 84, 'TIER 2 · API, WEBSOCKET & EXPORT', 'Node.js + Express REST + /ws Telemetry + 7-Role RBAC + Server-Side PptxGenJS (.pptx) & Vector PDFKit (.pdf)');
    drawCard(32, 302, 896, 84, 'TIER 3 · 20-TABLE CLOUD SQL PERSISTENCE', 'PostgreSQL + PostGIS GeoJSON schemas with SQLite & Vercel serverless operational parity');
    drawCard(32, 398, 896, 84, 'TIER 4 · 6 EXTERNAL ADAPTERS', 'CITILINC GTFS/GPS · Hospital HMIS · Verified Lodging · 112/108 CAD · OSM Overpass · Edge Crowd Sensors');

    // 4 — Vector Bar Chart
    drawHeaderFooter(snapshot.slides[3]);
    drawCard(32, 108, 212, 56, 'TOTAL CROWD (SIM)', formatNum(m.totalEstimatedPopulation));
    drawCard(260, 108, 212, 56, 'TOTAL CAPACITY', formatNum(m.totalZoneCapacity));
    drawCard(488, 108, 212, 56, 'ACTIVE ALERTS', String(m.activeAlertsCount));
    drawCard(716, 108, 212, 56, 'OPEN INCIDENTS', String(m.openIncidentsCount));

    doc.rect(32, 180, 896, 306).fillAndStroke('#171717', '#303030');
    doc
      .font('Courier-Bold')
      .fontSize(9)
      .fillColor('#FFFFFF')
      .text('VECTOR CHART · ZONE POPULATION VS CAPACITY (LIVE DB)', 46, 192);
    doc.rect(740, 192, 10, 10).fill('#FFFFFF');
    doc.font('Helvetica').fontSize(8).fillColor('#D4D4D4').text('Population', 754, 193);
    doc.rect(820, 192, 10, 10).fill('#525252');
    doc.font('Helvetica').fontSize(8).fillColor('#D4D4D4').text('Capacity', 834, 193);

    const chartZones = snapshot.zonesChart.slice(0, 6);
    const maxVal = Math.max(
      1,
      ...chartZones.flatMap((z) => [z.estimatedPopulation, z.capacity]),
    );
    const chartLeft = 82;
    const chartBottom = 450;
    const chartHeight = 220;
    doc.moveTo(chartLeft, chartBottom).lineTo(900, chartBottom).lineWidth(1).stroke('#404040');
    chartZones.forEach((z, i) => {
      const gx = chartLeft + 24 + i * 132;
      const popH = Math.max(4, (z.estimatedPopulation / maxVal) * chartHeight);
      const capH = Math.max(4, (z.capacity / maxVal) * chartHeight);
      doc.rect(gx, chartBottom - popH, 34, popH).fill('#FFFFFF');
      doc.rect(gx + 38, chartBottom - capH, 34, capH).fill('#525252');
      doc.font('Courier-Bold').fontSize(8.5).fillColor('#FFFFFF').text(z.code, gx, chartBottom + 8, { width: 72, align: 'center' });
      doc.font('Courier').fontSize(7.5).fillColor('#A0A0A0').text(`${z.occupancyPct}%`, gx, chartBottom - popH - 12, {
        width: 34,
        align: 'center',
      });
    });

    // 5
    drawHeaderFooter(snapshot.slides[4]);
    drawCard(32, 110, 286, 376, 'LEAFLET + MAPLIBRE GL JS', 'Default original-color Leaflet map alongside optional MapLibre GL JS WebGL engine, zone polygons & heatmaps.');
    drawCard(337, 110, 286, 376, 'GOOGLE MAPS PLATFORM', '@vis.gl/react-google-maps adapter with clean API-key check and unified drawer navigation handoff.');
    drawCard(642, 110, 286, 376, 'GLOBAL SEARCH (⌘K)', 'Unified cross-entity search across zones, 16 facility categories, CITILINC stops & incidents with distance sort.');

    // 6
    drawHeaderFooter(snapshot.slides[5]);
    snapshot.categoryCounts.forEach((c, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      drawCard(
        32 + col * 228,
        110 + row * 94,
        214,
        82,
        c.label.toUpperCase(),
        `Group: ${c.group}\nSites: ${c.count} (${c.verifiedCount} verified)`,
      );
    });

    // 7
    drawHeaderFooter(snapshot.slides[6]);
    drawCard(
      32,
      110,
      438,
      376,
      'CITILINC TRANSIT CONSOLE',
      `Seeded Stops: ${m.citilincStopsCount}\nSeeded Routes: ${m.citilincRoutesCount}\n\nIncludes GPS nearest-stop lookup, stop sequence corridors & Admin stop/route creation.`,
    );
    drawCard(
      490,
      110,
      438,
      376,
      'OFFICIAL CITILINC CHANNELS',
      'Official Portal: https://citilinc.nmc.gov.in/\n\nOfficial Nashik Mahanagar Parivahan Mahamandal Ltd channels linked directly without inventing live bus ETAs.',
      '#10B981',
    );

    // 8
    drawHeaderFooter(snapshot.slides[7]);
    drawCard(32, 110, 286, 376, 'MEDICAL (108 / 112)', 'Nearest trauma strip, 6 care filters, hours & zero invented bed counts.', '#EF4444');
    drawCard(337, 110, 286, 376, 'ACCOMMODATION', 'Hotels, Guesthouses, Lodges & Dharamshalas with 2/5/15km filters & honest tariff status.');
    drawCard(642, 110, 286, 376, 'PILGRIM DINING', 'Pure Veg / Veg & Non-Veg badges, cuisine search & Budget / Family / Near-Ghat filters.');

    // 9
    drawHeaderFooter(snapshot.slides[8]);
    drawCard(32, 110, 438, 376, '6 SECURITY FILTERS', 'Police Stations · Temporary Posts · Assistance Booths · Women Desks (1091) · Traffic Police · Fire (101) & Control Rooms (112).');
    drawCard(
      490,
      110,
      438,
      376,
      'CITIZEN INCIDENT QUEUE',
      `Open / Tracked Reports: ${m.citizenReportsCount}\n\nTransparent 4-stage lifecycle routing citizen & volunteer reports to Security Admins.`,
      '#F59E0B',
    );

    // 10
    drawHeaderFooter(snapshot.slides[9]);
    drawCard(32, 110, 438, 376, 'FACILITY ADMIN CONSOLE', '16-category CRUD, verification approvals, RFC-4180 CSV bulk import with dup protection & OSM Overpass sync.');
    drawCard(490, 110, 438, 376, '7-ROLE DOMAIN RBAC', snapshot.roles.map((r) => `• ${r.name}: ${r.scope}`).join('\n'));

    // 11
    drawHeaderFooter(snapshot.slides[10]);
    drawCard(
      32,
      110,
      438,
      376,
      `${snapshot.postgresTables.length} POSTGRESQL TABLES`,
      snapshot.postgresTables.map((t) => `• ${t.name} [${t.domain}]`).join('\n'),
    );
    drawCard(
      490,
      110,
      438,
      376,
      '6 PLUGGABLE PROVIDER ADAPTERS',
      snapshot.adapters.map((a) => `• ${a.name} (${a.category}) — ${a.status}`).join('\n\n'),
    );

    // 12
    drawHeaderFooter(snapshot.slides[11]);
    drawCard(
      32,
      110,
      438,
      376,
      'VERIFICATION & QA',
      'Automated backend REST/RBAC/Export tests + Next.js strict build + verified live deployment at https://kumbh360.vercel.app.',
      '#10B981',
    );
    drawCard(
      490,
      110,
      438,
      376,
      'SIMHASTHA 2027 ROADMAP',
      '• Phase 1: Core platform & 16-category GIS ready\n• Phase 2: Municipal GTFS-RT, HMIS & 112 integration\n• Phase 3: Full 2027 multi-agency operations',
    );

    doc.end();
  });
}

router.get('/data', (_req, res) => {
  const snapshot = collectPresentationSnapshot();
  res.json(snapshot);
});

router.get('/pptx', async (_req, res, next) => {
  try {
    const snapshot = collectPresentationSnapshot();
    const buf = await generatePptxBuffer(snapshot);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="Kumbh360-Executive-Deck-2027.pptx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.get('/pdf', async (_req, res, next) => {
  try {
    const snapshot = collectPresentationSnapshot();
    const buf = await generatePdfBuffer(snapshot);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="Kumbh360-Executive-Deck-2027.pdf"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

export default router;
