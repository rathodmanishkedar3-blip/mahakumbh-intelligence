import PptxGenJS from 'pptxgenjs';
import PDFDocument from 'pdfkit';
import facilitiesSeed from '@/data/facilities16.json';
import { demoStore } from './serverlessStore';
import type { PresentationSlidePayload, PresentationSnapshot } from '@/types';

const POSTGRES_TABLES_META: Array<{ name: string; domain: string }> = [
  { name: 'roles', domain: 'Auth & RBAC' },
  { name: 'users', domain: 'Auth & RBAC' },
  { name: 'zones', domain: 'GIS & Crowd' },
  { name: 'locations', domain: 'GIS & Crowd' },
  { name: 'facilities', domain: '16-Category Infra' },
  { name: 'citilinc_stops', domain: 'CITILINC' },
  { name: 'citilinc_routes', domain: 'CITILINC' },
  { name: 'citilinc_route_stops', domain: 'CITILINC' },
  { name: 'medical_facilities_meta', domain: 'Medical' },
  { name: 'accommodation_meta', domain: 'Stay' },
  { name: 'restaurant_meta', domain: 'Dining' },
  { name: 'security_posts_meta', domain: 'Security' },
  { name: 'citizen_incident_reports', domain: 'Security' },
  { name: 'population_observations', domain: 'Crowd Analytics' },
  { name: 'density_observations', domain: 'Crowd Analytics' },
  { name: 'crowd_flow_observations', domain: 'Crowd Analytics' },
  { name: 'alerts', domain: 'Emergency' },
  { name: 'incidents', domain: 'Emergency' },
  { name: 'documents_intelligence', domain: 'Analytics & Docs' },
  { name: 'provider_adapters', domain: 'Adapters' },
  { name: 'audit_logs', domain: 'Governance' },
  { name: 'system_settings', domain: 'Governance' },
];

const RBAC_ROLES_LIST = [
  { id: 'super_admin', name: 'Super Admin', scope: 'Full platform governance, RBAC & audit' },
  { id: 'infrastructure_admin', name: 'Infrastructure Admin', scope: 'All 16 facilities, CSV bulk & OSM sync' },
  { id: 'transport_admin', name: 'Transport Admin', scope: 'CITILINC stops, shuttle routes & parking' },
  { id: 'medical_admin', name: 'Medical Admin', scope: 'Hospitals, emergency medical camps & 108/112' },
  { id: 'accommodation_admin', name: 'Accommodation Admin', scope: 'Hotels, guesthouses, lodges & dining' },
  { id: 'security_admin', name: 'Security Admin', scope: 'Police, fire, control rooms & citizen triage' },
  { id: 'observer', name: 'Read-Only Operator', scope: 'Live telemetry monitoring & analytics view' },
];

export function collectServerlessPresentationSnapshot(): PresentationSnapshot {
  demoStore.maybeTickSimulation();
  const zones = [...demoStore.zones].sort((a, b) => b.currentPopulation - a.currentPopulation);
  const facilities = demoStore.facilities;

  const totalEstimatedPopulation = zones.reduce((s, z) => s + z.currentPopulation, 0);
  const totalZoneCapacity = zones.reduce((s, z) => s + z.capacity, 0);
  const criticalZonesCount = zones.filter((z) => z.densityStatus === 'critical').length;
  const verifiedFacilitiesCount = facilities.filter(
    (f) => String(f.verificationStatus).toLowerCase() === 'verified',
  ).length;

  const categoryCounts = facilitiesSeed.categories.map((cat) => {
    const items = facilities.filter((f) => f.category === cat.id);
    return {
      id: cat.id,
      label: cat.label,
      group: cat.group,
      count: items.length,
      verifiedCount: items.filter((f) => String(f.verificationStatus).toLowerCase() === 'verified').length,
    };
  });

  const slides: PresentationSlidePayload[] = [
    {
      slideNumber: 1,
      kicker: 'SLIDE 01 · EXECUTIVE COVER',
      title: 'Kumbh 360 — Integrated Crowd Intelligence & Mela Operations',
      subtitle: 'Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027 Command Platform',
      speakerNotes:
        'Introduce Kumbh 360 built for Simhastha 2027. Emphasize zero data fabrication and live PostgreSQL + dual-engine GIS telemetry.',
    },
    {
      slideNumber: 2,
      kicker: 'SLIDE 02 · CHALLENGE & MISSION',
      title: 'Multi-Corridor Crowd Surges & Unified Command',
      subtitle: 'Connecting Godavari Ghats, Trimbakeshwar & Municipal Infrastructure',
      speakerNotes:
        'Explain multi-corridor Shahi Snan crowd peaks, aggregate-only privacy, and zero fabrication of unverified listings.',
    },
    {
      slideNumber: 3,
      kicker: 'SLIDE 03 · SYSTEM ARCHITECTURE',
      title: 'Enterprise Stack & 20-Table Cloud SQL Schema',
      subtitle: 'React/Next.js + Dual-Engine GIS + Express/WebSocket + PostgreSQL/PostGIS',
      speakerNotes:
        'Walk through Presentation/GIS Client, REST/WebSocket + 7-Role RBAC, 20+ PostGIS tables, and 6 external adapters.',
    },
    {
      slideNumber: 4,
      kicker: 'SLIDE 04 · LIVE TELEMETRY & CHART',
      title: 'Live Crowd Occupancy vs. Zone Capacity',
      subtitle: 'Real-Time Snapshot Across Monitored Sectors',
      speakerNotes:
        'Highlight the live zone population vs. capacity chart mirrored directly from active telemetry.',
    },
    {
      slideNumber: 5,
      kicker: 'SLIDE 05 · DUAL-ENGINE GIS COMMAND MAP',
      title: 'Leaflet, MapLibre GL JS & Google Maps Platform',
      subtitle: '16 Independently Toggleable Layers, Polygons, Heatmaps & Global Search',
      speakerNotes:
        'Demonstrate original-color Leaflet default alongside MapLibre WebGL clustering, Google Maps adapter, and ⌘K search.',
    },
    {
      slideNumber: 6,
      kicker: 'SLIDE 06 · 16 FACILITY CATEGORIES',
      title: 'Complete Pilgrim & Mela Infrastructure Directory',
      subtitle: 'Unified Schema, Provenance Verification & Live Site Counts',
      speakerNotes:
        'Review coverage across all 16 facility categories supporting pilgrims and Mela administrators.',
    },
    {
      slideNumber: 7,
      kicker: 'SLIDE 07 · CITILINC PUBLIC TRANSIT',
      title: 'Nashik Municipal Bus Corridor & Shuttle Readiness',
      subtitle: 'GPS Nearest-Stop Discovery, Route Explorer & Official CITILINC Channels',
      speakerNotes:
        'Showcase corridor routing and verified official CITILINC portal & mobile app links without inventing live ETAs.',
    },
    {
      slideNumber: 8,
      kicker: 'SLIDE 08 · MEDICAL, STAYS & DINING',
      title: 'Trauma Care, Audited Stays & Pilgrim Bhojanalayas',
      subtitle: 'India 108 / 112 Prominence, Verified Tariffs Only & Dietary Tagging',
      speakerNotes:
        'Detail emergency care triage, lodging proximity filters, and vegetarian/non-veg dietary filtering.',
    },
    {
      slideNumber: 9,
      kicker: 'SLIDE 09 · POLICE, SECURITY & INCIDENTS',
      title: 'Security Operations & Citizen Incident Reporting Queue',
      subtitle: '6 Specialized Security Filters + 4-Step Transparent Triage Lifecycle',
      speakerNotes:
        'Explain 1091 Women Help Desks, 101 Fire, 112 Command, and the citizen-to-Security-Admin incident workflow.',
    },
    {
      slideNumber: 10,
      kicker: 'SLIDE 10 · FACILITY ADMIN & 7-ROLE RBAC',
      title: 'Operational Governance, Bulk CSV, Overpass Sync & RBAC',
      subtitle: 'Domain-Scoped Administration & Immutable Security Audit Trail',
      speakerNotes:
        'Highlight RFC-4180 CSV bulk import with 30m duplicate checks, OSM Overpass sync, and 7-role RBAC.',
    },
    {
      slideNumber: 11,
      kicker: 'SLIDE 11 · DATA SCHEMA & 6 ADAPTERS',
      title: '20 Normalized Tables & Pluggable External Connectors',
      subtitle: 'GTFS/GPS, Hospital HMIS, Booking APIs, Emergency 112, OSM Overpass & Sensors',
      speakerNotes:
        'Show normalized database architecture and decoupled adapter readiness for municipal agencies.',
    },
    {
      slideNumber: 12,
      kicker: 'SLIDE 12 · VERIFICATION & 2027 ROADMAP',
      title: 'Automated Verification & Simhastha 2027 Deployment Plan',
      subtitle: 'Phase 1 Pilot -> Phase 2 Agency Integration -> Phase 3 Live Mela Operations',
      speakerNotes:
        'Summarize automated QA suite and 3-phase Simhastha 2027 commissioning plan.',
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
      citilincStopsCount: demoStore.citilincStops.length,
      citilincRoutesCount: demoStore.citilincRoutes.length,
      activeAlertsCount: demoStore.alerts.filter((a) => a.status === 'active' || a.status === 'acknowledged').length,
      openIncidentsCount: demoStore.incidents.filter((i) => i.status !== 'closed').length,
      citizenReportsCount: demoStore.citizenReports.length,
      adapterCount: demoStore.providerAdapters.length,
      tableCount: POSTGRES_TABLES_META.length,
      roleCount: RBAC_ROLES_LIST.length,
    },
    zonesChart: zones.map((z) => ({
      code: z.code,
      name: z.name,
      estimatedPopulation: z.currentPopulation,
      capacity: z.capacity,
      occupancyPct: Number(z.occupancyPct.toFixed(1)),
      densityStatus: z.densityStatus,
    })),
    categoryCounts,
    adapters: demoStore.providerAdapters.map((a) => ({
      id: a.id,
      name: a.name,
      category: `${a.domain} (${a.mode})`,
      status: a.status,
      lastSyncAt: a.lastSyncAt,
    })),
    roles: RBAC_ROLES_LIST,
    postgresTables: POSTGRES_TABLES_META,
    slides,
  };
}

function fmt(n: number): string {
  return n.toLocaleString('en-IN');
}

export async function generateFrontendPptxBuffer(snapshot: PresentationSnapshot): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = 'Kumbh 360 Executive Deck — Simhastha 2027';

  const C_BG = '080808';
  const C_CARD = '171717';
  const C_BORDER = '303030';
  const C_WHITE = 'FFFFFF';
  const C_MUTED = 'A0A0A0';
  const C_DIM = '707070';

  const addFrame = (slide: PptxGenJS.Slide, meta: PresentationSlidePayload) => {
    slide.background = { color: C_BG };
    slide.addShape(pptx.ShapeType.rect, { x: 0.45, y: 0.35, w: 12.43, h: 0.02, fill: { color: C_BORDER } });
    slide.addText(meta.kicker, { x: 0.45, y: 0.44, w: 8.5, h: 0.25, fontSize: 9, bold: true, color: C_MUTED, fontFace: 'Consolas' });
    slide.addText('KUMBH 360 · DEMO MODE', { x: 9.8, y: 0.44, w: 3.08, h: 0.25, align: 'right', fontSize: 9, bold: true, color: 'F59E0B', fontFace: 'Consolas' });
    slide.addText(meta.title, { x: 0.45, y: 0.72, w: 12.43, h: 0.42, fontSize: 22, bold: true, color: C_WHITE, fontFace: 'Calibri' });
    slide.addText(meta.subtitle, { x: 0.45, y: 1.14, w: 12.43, h: 0.28, fontSize: 11, color: C_MUTED, fontFace: 'Calibri' });
    slide.addShape(pptx.ShapeType.rect, { x: 0.45, y: 6.98, w: 12.43, h: 0.015, fill: { color: C_BORDER } });
    slide.addText(`Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027 · ${snapshot.generatedAt.slice(0, 19)}Z`, { x: 0.45, y: 7.05, w: 9.5, h: 0.25, fontSize: 8.5, color: C_DIM });
    slide.addText(`${meta.slideNumber} / 12`, { x: 11.4, y: 7.05, w: 1.48, h: 0.25, align: 'right', fontSize: 8.5, bold: true, color: C_MUTED, fontFace: 'Consolas' });
    slide.addNotes(meta.speakerNotes);
  };

  const addBox = (slide: PptxGenJS.Slide, x: number, y: number, w: number, h: number, title: string, body: string, border = C_BORDER) => {
    slide.addShape(pptx.ShapeType.rect, { x, y, w, h, fill: { color: C_CARD }, line: { color: border, width: 1 } });
    slide.addText(title, { x: x + 0.16, y: y + 0.12, w: w - 0.32, h: 0.28, fontSize: 11, bold: true, color: C_WHITE });
    slide.addText(body, { x: x + 0.16, y: y + 0.44, w: w - 0.32, h: h - 0.54, fontSize: 10, color: C_MUTED, valign: 'top' });
  };

  const m = snapshot.metrics;

  const s1 = pptx.addSlide();
  addFrame(s1, snapshot.slides[0]);
  addBox(s1, 0.45, 1.65, 7.6, 3.3, 'MISSION STATEMENT', 'Unified Integrated Command and Control Centre (ICCC) engineered for Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027.\n\nUnifies GIS crowd telemetry, 16 pilgrim categories, CITILINC transit readiness & zero-fabrication governance.');
  addBox(s1, 8.25, 1.65, 4.63, 0.74, 'ESTIMATED CROWD (SIM)', fmt(m.totalEstimatedPopulation));
  addBox(s1, 8.25, 2.5, 4.63, 0.74, 'MONITORED ZONES', `${m.monitoredZonesCount} zones (${m.criticalZonesCount} critical)`);
  addBox(s1, 8.25, 3.35, 4.63, 0.74, 'FACILITY DIRECTORY', `${m.facilitiesCount} sites / 16 categories`);
  addBox(s1, 8.25, 4.2, 4.63, 0.74, 'POSTGRESQL & ADAPTERS', `${m.tableCount} tables · ${m.adapterCount} adapters`);
  addBox(s1, 0.45, 5.15, 12.43, 1.55, 'DATA INTEGRITY & PRIVACY', 'Aggregate crowd counts only — zero facial recognition or PII tracking. Phone contacts, bed counts, live ETAs & tariffs are never fabricated.');

  const s2 = pptx.addSlide();
  addFrame(s2, snapshot.slides[1]);
  addBox(s2, 0.45, 1.65, 4.0, 4.9, 'OPERATIONAL CHALLENGES', '• Shahi Snan multi-corridor crowd surges across Godavari & Trimbakeshwar.\n\n• Agency silos between municipal, medical & police ops.', 'EF4444');
  addBox(s2, 4.68, 1.65, 4.0, 4.9, 'KUMBH 360 SOLUTION', '• Single GIS map + 16 facility layers & threshold alerts.\n\n• Citizen incident queue routed directly to Security Admins.', '10B981');
  addBox(s2, 8.9, 1.65, 3.98, 4.9, 'PROVENANCE STANDARD', '• Mandatory DEMO MODE / SIMULATED tags.\n\n• Zero synthetic phone numbers, beds, tariffs or reviews.', 'F59E0B');

  const s3 = pptx.addSlide();
  addFrame(s3, snapshot.slides[2]);
  ['TIER 1 · NEXT.JS + DUAL-ENGINE GIS', 'TIER 2 · EXPRESS REST + WEBSOCKET + 7-ROLE RBAC', `TIER 3 · ${m.tableCount}-TABLE CLOUD SQL POSTGRESQL / POSTGIS`, `TIER 4 · ${m.adapterCount} EXTERNAL ADAPTERS`].forEach((t, i) => {
    addBox(s3, 0.45, 1.62 + i * 1.3, 12.43, 1.15, t, snapshot.slides[2].subtitle);
  });

  const s4 = pptx.addSlide();
  addFrame(s4, snapshot.slides[3]);
  addBox(s4, 0.45, 1.6, 2.98, 0.9, 'TOTAL CROWD (SIM)', fmt(m.totalEstimatedPopulation));
  addBox(s4, 3.6, 1.6, 2.98, 0.9, 'TOTAL CAPACITY', fmt(m.totalZoneCapacity));
  addBox(s4, 6.75, 1.6, 2.98, 0.9, 'ACTIVE ALERTS', String(m.activeAlertsCount));
  addBox(s4, 9.9, 1.6, 2.98, 0.9, 'OPEN INCIDENTS', String(m.openIncidentsCount));
  const chartZones = snapshot.zonesChart.slice(0, 6);
  s4.addShape(pptx.ShapeType.rect, { x: 0.45, y: 2.68, w: 12.43, h: 4.1, fill: { color: C_CARD }, line: { color: C_BORDER, width: 1 } });
  s4.addChart(
    pptx.ChartType.bar,
    [
      { name: 'Estimated Population', labels: chartZones.map((z) => z.code), values: chartZones.map((z) => z.estimatedPopulation) },
      { name: 'Zone Capacity', labels: chartZones.map((z) => z.code), values: chartZones.map((z) => z.capacity) },
    ],
    { x: 0.65, y: 2.9, w: 12.0, h: 3.7, barDir: 'col', barGrouping: 'clustered', chartColors: ['FFFFFF', '525252'], catAxisLabelColor: 'A0A0A0', valAxisLabelColor: 'A0A0A0', showLegend: true, legendPos: 't', legendColor: 'E5E5E5' },
  );

  const s5 = pptx.addSlide();
  addFrame(s5, snapshot.slides[4]);
  addBox(s5, 0.45, 1.65, 3.95, 4.9, 'LEAFLET + MAPLIBRE GL JS', 'Original-color Leaflet map alongside MapLibre GL JS WebGL layer toggle, zone polygons & crowd heatmap.');
  addBox(s5, 4.69, 1.65, 3.95, 4.9, 'GOOGLE MAPS PLATFORM', '@vis.gl/react-google-maps integration with graceful API-key readiness check & external directions handoff.');
  addBox(s5, 8.93, 1.65, 3.95, 4.9, 'GLOBAL SEARCH (⌘K)', 'Synchronized cross-entity search across zones, 16 facility categories, CITILINC stops & incidents.');

  const s6 = pptx.addSlide();
  addFrame(s6, snapshot.slides[5]);
  snapshot.categoryCounts.forEach((c, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    addBox(s6, 0.45 + col * 3.15, 1.65 + row * 1.28, 2.98, 1.14, c.label.toUpperCase(), `Group: ${c.group}\nSites: ${c.count} (${c.verifiedCount} verified)`);
  });

  const s7 = pptx.addSlide();
  addFrame(s7, snapshot.slides[6]);
  addBox(s7, 0.45, 1.65, 6.05, 4.9, 'CITILINC TRANSIT ENGINE', `Stops: ${m.citilincStopsCount} · Shuttle Routes: ${m.citilincRoutesCount}\nGPS nearest-stop lookup & Admin route registration.`);
  addBox(s7, 6.83, 1.65, 6.05, 4.9, 'OFFICIAL CITILINC CHANNELS', 'Web Portal: https://citilinc.nmc.gov.in/\nAndroid & iOS municipal apps linked directly without fabricated live ETAs.', '10B981');

  const s8 = pptx.addSlide();
  addFrame(s8, snapshot.slides[7]);
  addBox(s8, 0.45, 1.65, 3.95, 4.9, 'HOSPITALS & TRAUMA (108/112)', '6 specialized medical filters with honest bed/contact provenance.', 'EF4444');
  addBox(s8, 4.69, 1.65, 3.95, 4.9, 'ACCOMMODATION', 'Hotels, Guesthouses, Lodges & Dharamshalas with 2/5/15 km radius filters.');
  addBox(s8, 8.93, 1.65, 3.95, 4.9, 'PILGRIM DINING', 'Pure Veg & Mixed cuisine directory with Budget / Family / Near-Ghat filters.');

  const s9 = pptx.addSlide();
  addFrame(s9, snapshot.slides[8]);
  addBox(s9, 0.45, 1.65, 5.95, 4.9, '6 SECURITY FILTERS', 'Police Stations · Temporary Posts · Assistance Booths · Women Desks (1091) · Traffic · Fire (101) & Control Rooms (112).');
  addBox(s9, 6.73, 1.65, 6.15, 4.9, 'CITIZEN INCIDENT QUEUE', `Tracked Citizen Reports: ${m.citizenReportsCount}\n4-step workflow from public report to Security Admin dispatch.`, 'F59E0B');

  const s10 = pptx.addSlide();
  addFrame(s10, snapshot.slides[9]);
  addBox(s10, 0.45, 1.65, 5.95, 4.9, 'FACILITY ADMIN LIFECYCLE', '16-category CRUD, verification approvals, RFC-4180 CSV bulk import with dup protection & OSM Overpass sync.');
  addBox(s10, 6.73, 1.65, 6.15, 4.9, '7-ROLE DOMAIN RBAC', snapshot.roles.map((r) => `• ${r.name}: ${r.scope}`).join('\n'));

  const s11 = pptx.addSlide();
  addFrame(s11, snapshot.slides[10]);
  addBox(s11, 0.45, 1.65, 6.0, 4.9, `${snapshot.postgresTables.length} POSTGRESQL TABLES`, snapshot.postgresTables.map((t) => `• ${t.name} [${t.domain}]`).join('\n'));
  addBox(s11, 6.73, 1.65, 6.15, 4.9, '6 PLUGGABLE ADAPTERS', snapshot.adapters.map((a) => `• ${a.name} (${a.category}) — ${a.status}`).join('\n\n'));

  const s12 = pptx.addSlide();
  addFrame(s12, snapshot.slides[11]);
  addBox(s12, 0.45, 1.65, 5.95, 4.9, 'VERIFICATION COVERAGE', 'Backend API + RBAC + PPTX/PDF tests, TypeScript check & live Vercel production build.', '10B981');
  addBox(s12, 6.73, 1.65, 6.15, 4.9, 'SIMHASTHA 2027 ROADMAP', '• Phase 1: Operational Platform Ready\n• Phase 2: Municipal API & GTFS-RT Integration\n• Phase 3: Full 2027 Mela Operations');

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

export function generateFrontendPdfBuffer(snapshot: PresentationSnapshot): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [960, 540], margin: 0, autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const frame = (meta: PresentationSlidePayload) => {
      doc.addPage({ size: [960, 540], margin: 0 });
      doc.rect(0, 0, 960, 540).fill('#080808');
      doc.moveTo(32, 26).lineTo(928, 26).lineWidth(0.75).stroke('#303030');
      doc.font('Courier-Bold').fontSize(8.5).fillColor('#A0A0A0').text(meta.kicker, 32, 32);
      doc.fillColor('#F59E0B').text('KUMBH 360 · DEMO MODE', 720, 32, { width: 208, align: 'right' });
      doc.font('Helvetica-Bold').fontSize(19).fillColor('#FFFFFF').text(meta.title, 32, 50, { width: 896 });
      doc.font('Helvetica').fontSize(10).fillColor('#A0A0A0').text(meta.subtitle, 32, 76, { width: 896 });
      doc.moveTo(32, 504).lineTo(928, 504).lineWidth(0.75).stroke('#303030');
      doc.font('Helvetica').fontSize(8).fillColor('#707070').text(`Nashik–Trimbakeshwar Simhastha 2027 · ${snapshot.generatedAt.slice(0, 19)}Z`, 32, 512);
      doc.font('Courier-Bold').fontSize(8.5).fillColor('#A0A0A0').text(`${meta.slideNumber} / 12`, 820, 512, { width: 108, align: 'right' });
    };

    const card = (x: number, y: number, w: number, h: number, hTxt: string, bTxt: string, border = '#303030') => {
      doc.rect(x, y, w, h).fillAndStroke('#171717', border);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF').text(hTxt, x + 12, y + 10, { width: w - 24 });
      doc.font('Helvetica').fontSize(8.8).fillColor('#B0B0B0').text(bTxt, x + 12, y + 28, { width: w - 24, height: h - 36, lineGap: 2 });
    };

    const m = snapshot.metrics;

    frame(snapshot.slides[0]);
    card(32, 110, 540, 240, 'MISSION STATEMENT', 'Unified Integrated Command and Control Centre (ICCC) engineered for Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027.');
    card(588, 110, 340, 52, 'ESTIMATED CROWD (SIMULATED)', fmt(m.totalEstimatedPopulation));
    card(588, 172, 340, 52, 'MONITORED ZONES', `${m.monitoredZonesCount} zones (${m.criticalZonesCount} critical)`);
    card(588, 234, 340, 52, 'FACILITIES SEEDED', `${m.facilitiesCount} sites / 16 categories`);
    card(588, 296, 340, 54, 'POSTGRES & ADAPTERS', `${m.tableCount} tables · ${m.adapterCount} adapters`);
    card(32, 366, 896, 120, 'DATA INTEGRITY & PRIVACY', 'Aggregate counts only — zero facial recognition. Phone numbers, bed availability, live ETAs & tariffs are never fabricated.');

    frame(snapshot.slides[1]);
    card(32, 110, 286, 376, 'CHALLENGES', 'Multi-million pilgrim surges across ghats, fragmented municipal silos & unverified listings.', '#EF4444');
    card(337, 110, 286, 376, 'KUMBH 360 SOLUTION', 'Unified GIS map, 16 facility layers, dynamic thresholds & citizen incident triage.', '#10B981');
    card(642, 110, 286, 376, 'PROVENANCE RULE', 'Mandatory DEMO MODE labeling + Day White / Night Obsidian dual control room themes.', '#F59E0B');

    frame(snapshot.slides[2]);
    card(32, 110, 896, 84, 'TIER 1 · NEXT.JS + DUAL-ENGINE GIS', 'Leaflet Full-Color / MapLibre GL JS / Google Maps Platform + Recharts + ⌘K Global Search');
    card(32, 206, 896, 84, 'TIER 2 · EXPRESS + WEBSOCKET + EXPORT', 'REST API + /ws Telemetry + 7-Role RBAC + PptxGenJS (.pptx) & Vector PDFKit (.pdf)');
    card(32, 302, 896, 84, 'TIER 3 · CLOUD SQL POSTGRESQL + POSTGIS', `${m.tableCount} normalized tables with SQLite & Vercel serverless parity`);
    card(32, 398, 896, 84, 'TIER 4 · 6 EXTERNAL ADAPTERS', 'CITILINC GTFS/GPS · HMIS · Verified Lodging · 112 CAD · OSM Overpass · Crowd Counters');

    frame(snapshot.slides[3]);
    card(32, 108, 212, 56, 'TOTAL CROWD (SIM)', fmt(m.totalEstimatedPopulation));
    card(260, 108, 212, 56, 'TOTAL CAPACITY', fmt(m.totalZoneCapacity));
    card(488, 108, 212, 56, 'ACTIVE ALERTS', String(m.activeAlertsCount));
    card(716, 108, 212, 56, 'OPEN INCIDENTS', String(m.openIncidentsCount));
    doc.rect(32, 180, 896, 306).fillAndStroke('#171717', '#303030');
    doc.font('Courier-Bold').fontSize(9).fillColor('#FFFFFF').text('VECTOR CHART · ZONE POPULATION VS CAPACITY', 46, 192);
    const chartZones = snapshot.zonesChart.slice(0, 6);
    const maxVal = Math.max(1, ...chartZones.flatMap((z) => [z.estimatedPopulation, z.capacity]));
    doc.moveTo(82, 450).lineTo(900, 450).lineWidth(1).stroke('#404040');
    chartZones.forEach((z, i) => {
      const gx = 106 + i * 132;
      const popH = Math.max(4, (z.estimatedPopulation / maxVal) * 220);
      const capH = Math.max(4, (z.capacity / maxVal) * 220);
      doc.rect(gx, 450 - popH, 34, popH).fill('#FFFFFF');
      doc.rect(gx + 38, 450 - capH, 34, capH).fill('#525252');
      doc.font('Courier-Bold').fontSize(8.5).fillColor('#FFFFFF').text(z.code, gx, 458, { width: 72, align: 'center' });
    });

    frame(snapshot.slides[4]);
    card(32, 110, 286, 376, 'LEAFLET + MAPLIBRE GL JS', 'Original-color Leaflet default alongside optional MapLibre GL JS WebGL engine.');
    card(337, 110, 286, 376, 'GOOGLE MAPS PLATFORM', '@vis.gl/react-google-maps adapter & external navigation handoff.');
    card(642, 110, 286, 376, 'GLOBAL SEARCH (⌘K)', 'Unified cross-entity search across zones, 16 categories, CITILINC stops & incidents.');

    frame(snapshot.slides[5]);
    snapshot.categoryCounts.forEach((c, idx) => {
      card(32 + (idx % 4) * 228, 110 + Math.floor(idx / 4) * 94, 214, 82, c.label.toUpperCase(), `${c.count} sites (${c.verifiedCount} verified)`);
    });

    frame(snapshot.slides[6]);
    card(32, 110, 438, 376, 'CITILINC TRANSIT', `Stops: ${m.citilincStopsCount} · Routes: ${m.citilincRoutesCount} with GPS nearest-stop locator.`);
    card(490, 110, 438, 376, 'OFFICIAL CHANNELS', 'https://citilinc.nmc.gov.in/ + official Android/iOS portals.', '#10B981');

    frame(snapshot.slides[7]);
    card(32, 110, 286, 376, 'MEDICAL (108 / 112)', 'Nearest trauma strip & 6 care filters with zero fabricated bed counts.', '#EF4444');
    card(337, 110, 286, 376, 'ACCOMMODATION', 'Hotels, Guesthouses, Lodges & Dharamshalas with 2/5/15 km proximity filters.');
    card(642, 110, 286, 376, 'PILGRIM DINING', 'Pure Veg & Mixed dietary classification with Budget / Family / Near-Ghat filters.');

    frame(snapshot.slides[8]);
    card(32, 110, 438, 376, '6 SECURITY FILTERS', 'Police · Temporary Posts · Assistance Booths · Women Desks (1091) · Traffic · Fire (101) & Control Rooms.');
    card(490, 110, 438, 376, 'CITIZEN INCIDENT QUEUE', `Active Citizen Reports: ${m.citizenReportsCount}\n4-step public-to-Security-Admin dispatch flow.`, '#F59E0B');

    frame(snapshot.slides[9]);
    card(32, 110, 438, 376, 'FACILITY ADMIN', '16-category CRUD, verification approvals, RFC-4180 CSV import & Overpass sync.');
    card(490, 110, 438, 376, '7-ROLE DOMAIN RBAC', snapshot.roles.map((r) => `• ${r.name}: ${r.scope}`).join('\n'));

    frame(snapshot.slides[10]);
    card(32, 110, 438, 376, `${snapshot.postgresTables.length} POSTGRESQL TABLES`, snapshot.postgresTables.map((t) => `• ${t.name} [${t.domain}]`).join('\n'));
    card(490, 110, 438, 376, '6 EXTERNAL ADAPTERS', snapshot.adapters.map((a) => `• ${a.name} — ${a.status}`).join('\n\n'));

    frame(snapshot.slides[11]);
    card(32, 110, 438, 376, 'AUTOMATED VERIFICATION', 'Backend REST/RBAC/Export tests + Next.js strict production build.', '#10B981');
    card(490, 110, 438, 376, '2027 ROADMAP', 'Phase 1 Pilot Ready -> Phase 2 Municipal Connectors -> Phase 3 Live Mela Ops.');

    doc.end();
  });
}
