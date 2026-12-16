import { NextRequest, NextResponse } from 'next/server';
import { demoStore, haversineKm } from '@/lib/serverlessStore';
import { collectServerlessPresentationSnapshot } from '@/lib/presentationGenerator';
import facilitiesSeed from '@/data/facilities16.json';
import type { FacilityCategory16, RoleId } from '@/types';

function parseCsvRow(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function hasPerm(perms: string[], ...req: string[]) {
  return perms.includes('*') || req.some((p) => perms.includes(p));
}

export async function GET(req: NextRequest, context: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await context.params;
  const path = '/' + slug.join('/');
  demoStore.maybeTickSimulation();

  if (path === '/health') {
    return NextResponse.json({
      status: 'ok',
      service: 'mahakumbh-intelligence-vercel',
      demoMode: true,
      dbDriver: 'serverless-demo',
      timestamp: new Date().toISOString(),
    });
  }

  const user = demoStore.verifyUserToken(req.headers.get('authorization'));
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  if (path === '/auth/me') {
    return NextResponse.json({ user, demoMode: true });
  }

  if (path === '/dashboard/overview') {
    const zones = demoStore.zones;
    const estVisitors = zones.reduce((s, z) => s + z.currentPopulation, 0);
    const totalCap = zones.reduce((s, z) => s + z.capacity, 0);
    const low = zones.filter((z) => z.densityStatus === 'low').length;
    const mod = zones.filter((z) => z.densityStatus === 'moderate').length;
    const high = zones.filter((z) => z.densityStatus === 'high').length;
    const crit = zones.filter((z) => z.densityStatus === 'critical').length;

    const medical = demoStore.locations.filter((l) => l.category === 'hospital' || l.category === 'medical_camp');
    const security = demoStore.locations.filter((l) =>
      ['police_station', 'fire_station', 'control_room'].includes(l.category),
    );
    const utility = demoStore.locations.filter((l) => l.category === 'drinking_water' || l.category === 'toilet');

    const surgeForecasts = zones
      .map((z) => {
        const net = z.incomingRatePerHr - z.outgoingRatePerHr;
        const rem = Math.max(0, z.capacity - z.currentPopulation);
        const hoursToFull = net > 0 ? Number((rem / net).toFixed(2)) : null;
        return {
          zoneId: z.id,
          code: z.code,
          name: z.name,
          netInflowPerHr: net,
          hoursToFull,
          occupancyPct: z.occupancyPct,
        };
      })
      .filter((f) => f.hoursToFull !== null && f.hoursToFull <= 8)
      .sort((a, b) => (a.hoursToFull ?? 99) - (b.hoursToFull ?? 99))
      .slice(0, 4);

    return NextResponse.json({
      demoMode: true,
      isSimulated: true,
      generatedAt: new Date().toISOString(),
      kpis: {
        estimatedVisitors: estVisitors,
        totalCapacity: totalCap,
        overallOccupancyPct: totalCap > 0 ? Number(((estVisitors / totalCap) * 100).toFixed(1)) : 0,
        totalZones: zones.length,
        lowDensityZones: low,
        moderateDensityZones: mod,
        highDensityZones: high,
        criticalDensityZones: crit,
        activeIncidents: demoStore.incidents.filter((i) => i.status !== 'closed').length,
        activeAlerts: demoStore.alerts.filter((a) => a.status !== 'resolved').length,
        medicalFacilitiesTotal: medical.length,
        medicalFacilitiesAvailable: medical.filter((m) => m.status === 'operational').length,
      },
      densityDistribution: [
        { level: 'low', label: 'Low (<50%)', count: low, color: '#22c55e' },
        { level: 'moderate', label: 'Moderate (50-75%)', count: mod, color: '#eab308' },
        { level: 'high', label: 'High (75-90%)', count: high, color: '#f97316' },
        { level: 'critical', label: 'Critical (>90%)', count: crit, color: '#ef4444' },
      ],
      populationTrend: demoStore.populationHistory,
      zones,
      recentIncidents: demoStore.incidents.slice(0, 6).map((i) => ({
        ...i,
        location_name: i.locationName,
        responding_unit: i.respondingUnit,
      })),
      recentAlerts: demoStore.alerts.slice(0, 6),
      activityFeed: demoStore.auditLogs.slice(0, 10).map((a) => ({
        ...a,
        actor_username: a.actorUsername,
        created_at: a.createdAt,
      })),
      eventInfo: {
        eventName: 'Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027',
        operationalStatus: 'NATIONAL / STATE ICCC COMMAND DRILL (DEMO)',
        dataClassification: 'SIMULATED DEMONSTRATION DATA',
        nextKeyBathingWindow: 'Shahi Snan Readiness Window (Simulation Mode)',
      },
      readinessMatrix: {
        securityOperational: security.filter((s) => s.status === 'operational').length,
        securityTotal: security.length,
        medicalOperational: medical.filter((m) => m.status === 'operational').length,
        medicalTotal: medical.length,
        utilityOperational: utility.filter((u) => u.status === 'operational').length,
        utilityTotal: utility.length,
        surgeForecasts,
      },
    });
  }

  if (path === '/gis/layers') {
    const zonesGeojson = {
      type: 'FeatureCollection',
      features: demoStore.zones.map((z) => ({
        type: 'Feature',
        id: z.id,
        properties: { ...z, verificationStatus: 'DEMONSTRATION_ONLY' },
        geometry: z.boundaryGeojson,
      })),
    };

    const heatmapFeatures: unknown[] = [];
    for (const z of demoStore.zones) {
      const w = Math.max(0.15, Math.min(1.0, z.occupancyPct / 100));
      heatmapFeatures.push({
        type: 'Feature',
        properties: { zoneId: z.id, weight: w, population: z.currentPopulation, isSimulated: true },
        geometry: { type: 'Point', coordinates: [z.centroidLng, z.centroidLat] },
      });
      for (const [dlng, dlat] of [
        [0.0028, 0.002],
        [-0.0026, 0.0018],
        [0.0022, -0.0022],
        [-0.0024, -0.002],
      ]) {
        heatmapFeatures.push({
          type: 'Feature',
          properties: { zoneId: z.id, weight: Number((w * 0.78).toFixed(2)), isSimulated: true },
          geometry: { type: 'Point', coordinates: [z.centroidLng + dlng, z.centroidLat + dlat] },
        });
      }
    }

    const locFeatures = demoStore.locations.map((l) => ({
      type: 'Feature',
      id: l.id,
      properties: { ...l },
      geometry: { type: 'Point', coordinates: [l.longitude, l.latitude] },
    }));

    const zoneCentroids = new Map(demoStore.zones.map((z) => [z.id, [z.centroidLng, z.centroidLat]]));
    const movementFeatures = demoStore.corridors
      .map((c) => {
        const from = zoneCentroids.get(c.fromZoneId);
        const to = zoneCentroids.get(c.toZoneId);
        if (!from || !to) return null;
        return {
          type: 'Feature',
          properties: { ...c, isSimulated: true },
          geometry: { type: 'LineString', coordinates: [from, to] },
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      demoMode: true,
      isSimulated: true,
      disclaimer: 'All boundaries, coordinates, and crowd readings are simulated demonstration data.',
      layers: {
        zones: zonesGeojson,
        heatmap: { type: 'FeatureCollection', features: heatmapFeatures },
        locations: { type: 'FeatureCollection', features: locFeatures },
        gates: {
          type: 'FeatureCollection',
          features: locFeatures.filter((f) => f.properties.category === 'gate'),
        },
        incidents: {
          type: 'FeatureCollection',
          features: demoStore.incidents
            .filter((i) => i.status !== 'closed')
            .map((i) => ({
              type: 'Feature',
              id: i.id,
              properties: { ...i },
              geometry: { type: 'Point', coordinates: [i.longitude, i.latitude] },
            })),
        },
        roadsAndBridges: demoStore.getRoadsGeojson(),
        crowdMovement: { type: 'FeatureCollection', features: movementFeatures },
      },
    });
  }

  if (path === '/population') {
    const zones = demoStore.zones;
    const totalPop = zones.reduce((s, z) => s + z.currentPopulation, 0);
    const totalCap = zones.reduce((s, z) => s + z.capacity, 0);
    const totalIn = zones.reduce((s, z) => s + z.incomingRatePerHr, 0);
    const totalOut = zones.reduce((s, z) => s + z.outgoingRatePerHr, 0);
    return NextResponse.json({
      demoMode: true,
      isSimulated: true,
      summary: {
        totalPopulation: totalPop,
        totalCapacity: totalCap,
        overallOccupancyPct: Number(((totalPop / totalCap) * 100).toFixed(1)),
        netFlowPerHr: totalIn - totalOut,
        totalIncomingPerHr: totalIn,
        totalOutgoingPerHr: totalOut,
        lastUpdatedAt: zones[0]?.updatedAt || new Date().toISOString(),
      },
      zones: zones.map((z) => ({
        ...z,
        estimatedPopulation: z.currentPopulation,
        densityLevel: z.densityStatus,
      })),
      trends: demoStore.populationHistory,
    });
  }

  if (path === '/density') {
    const zones = demoStore.zones;
    const warnings = zones
      .filter((z) => z.densityStatus === 'critical' || z.densityStatus === 'high')
      .map((z) => ({
        zoneId: z.id,
        zoneName: z.name,
        densityLevel: z.densityStatus,
        occupancyPct: z.occupancyPct,
        densityPerSqm: z.densityPerSqm,
        message:
          z.densityStatus === 'critical'
            ? `SIMULATED CRITICAL CONGESTION: ${z.name} at ${z.occupancyPct}% (${z.densityPerSqm} pax/m²)`
            : `SIMULATED HIGH DENSITY WARNING: ${z.name} at ${z.occupancyPct}% (${z.densityPerSqm} pax/m²)`,
      }));
    const history = demoStore.populationHistory.map((h) => ({
      observed_at: h.timestamp,
      zone_id: 'Z-01',
      zone_name: 'All Zones Avg',
      density_per_sqm: Number(((h.avgOccupancyPct / 100) * 5.6).toFixed(2)),
      congestion_index: h.avgOccupancyPct,
    }));
    return NextResponse.json({ demoMode: true, isSimulated: true, thresholds: demoStore.thresholds, warnings, zones, history });
  }

  if (path === '/movement') {
    const c = demoStore.corridors;
    return NextResponse.json({
      demoMode: true,
      isSimulated: true,
      summary: {
        totalFlowPerMin: c.reduce((s, x) => s + x.flowRatePerMin, 0),
        avgVelocityMps: Number((c.reduce((s, x) => s + x.velocityMps, 0) / c.length).toFixed(2)),
        bottleneckCorridors: c.filter((x) => x.congestionLevel === 'bottleneck').length,
        monitoredCorridors: c.length,
      },
      corridors: c,
      zoneFlows: demoStore.zones.map((z) => ({
        zoneId: z.id,
        code: z.code,
        name: z.name,
        incomingRatePerHr: z.incomingRatePerHr,
        outgoingRatePerHr: z.outgoingRatePerHr,
        netRatePerHr: z.incomingRatePerHr - z.outgoingRatePerHr,
        occupancyPct: z.occupancyPct,
        densityStatus: z.densityStatus,
      })),
    });
  }

  if (path === '/zones') {
    const counts = new Map<string, number>();
    for (const l of demoStore.locations) {
      if (l.zoneId) counts.set(l.zoneId, (counts.get(l.zoneId) || 0) + 1);
    }
    return NextResponse.json({
      zones: demoStore.zones.map((z) => ({ ...z, locationCount: counts.get(z.id) || 0 })),
      demoMode: true,
    });
  }

  if (path === '/locations') {
    const cat = req.nextUrl.searchParams.get('category');
    const zoneId = req.nextUrl.searchParams.get('zoneId');
    const status = req.nextUrl.searchParams.get('status');
    const q = req.nextUrl.searchParams.get('q')?.trim().toLowerCase();

    const filtered = demoStore.locations.filter((l) => {
      if (cat && cat !== 'all' && l.category !== cat) return false;
      if (zoneId && zoneId !== 'all' && l.zoneId !== zoneId) return false;
      if (status && status !== 'all' && l.status !== status) return false;
      if (q && !l.name.toLowerCase().includes(q) && !l.address.toLowerCase().includes(q)) return false;
      return true;
    });
    return NextResponse.json({ locations: filtered, demoMode: true });
  }

  if (path === '/alerts') {
    const sev = req.nextUrl.searchParams.get('severity');
    const st = req.nextUrl.searchParams.get('status');
    const filtered = demoStore.alerts.filter((a) => {
      if (sev && sev !== 'all' && a.severity !== sev) return false;
      if (st && st !== 'all' && a.status !== st) return false;
      return true;
    });
    return NextResponse.json({ alerts: filtered, demoMode: true });
  }

  if (path === '/incidents') {
    const st = req.nextUrl.searchParams.get('status');
    const filtered = demoStore.incidents.filter((i) => (!st || st === 'all' ? true : i.status === st));
    return NextResponse.json({ incidents: filtered, demoMode: true });
  }

  if (path === '/analytics') {
    const totalCurrent = demoStore.zones.reduce((s, z) => s + z.currentPopulation, 0);
    const incMap = new Map<string, number>();
    for (const i of demoStore.incidents) incMap.set(i.type, (incMap.get(i.type) || 0) + 1);
    const sevMap = new Map<string, number>();
    for (const a of demoStore.alerts) sevMap.set(a.severity, (sevMap.get(a.severity) || 0) + 1);

    return NextResponse.json({
      demoMode: true,
      isSimulated: true,
      hourlyTrends: demoStore.populationHistory,
      dailyEstimates: [
        { day: 'Day -5 (Sim)', visitors: Math.round(totalCurrent * 0.62), capacityBaseline: 1825000 },
        { day: 'Day -4 (Sim)', visitors: Math.round(totalCurrent * 0.68), capacityBaseline: 1825000 },
        { day: 'Day -3 (Sim)', visitors: Math.round(totalCurrent * 0.74), capacityBaseline: 1825000 },
        { day: 'Day -2 (Sim)', visitors: Math.round(totalCurrent * 0.83), capacityBaseline: 1825000 },
        { day: 'Day -1 (Sim)', visitors: Math.round(totalCurrent * 0.91), capacityBaseline: 1825000 },
        { day: 'Today (Sim)', visitors: totalCurrent, capacityBaseline: 1825000 },
      ],
      zoneComparison: demoStore.zones.map((z) => ({
        id: z.id,
        code: z.code,
        name: z.name,
        population: z.currentPopulation,
        capacity: z.capacity,
        occupancyPct: z.occupancyPct,
      })),
      incidentFrequency: Array.from(incMap.entries()).map(([type, count]) => ({ type, count })),
      alertSeverityBreakdown: Array.from(sevMap.entries()).map(([severity, count]) => ({ severity, count })),
    });
  }

  if (path === '/analytics/export') {
    const type = req.nextUrl.searchParams.get('type') || 'zones';
    const rows: Array<Record<string, unknown>> =
      type === 'alerts'
        ? demoStore.alerts.map((a) => ({ id: a.id, title: a.title, severity: a.severity, status: a.status, location: a.locationName }))
        : type === 'incidents'
        ? demoStore.incidents.map((i) => ({ id: i.id, title: i.title, severity: i.severity, status: i.status, unit: i.respondingUnit }))
        : demoStore.zones.map((z) => ({ code: z.code, name: z.name, population: z.currentPopulation, capacity: z.capacity, occupancyPct: z.occupancyPct }));

    const headers = Object.keys(rows[0] || { notice: 'empty' });
    const csv = [
      `# Kumbh 360 - DEMO MODE EXPORT (${new Date().toISOString()})`,
      headers.join(','),
      ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="kumbh360-simulated-${type}.csv"`,
      },
    });
  }

  if (path === '/users/roles') {
    return NextResponse.json({ roles: demoStore.roles });
  }

  if (path === '/users') {
    if (!hasPerm(user.permissions, '*', 'audit:read')) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }
    return NextResponse.json({ users: demoStore.users });
  }

  if (path === '/users/audit-logs') {
    if (!hasPerm(user.permissions, '*', 'audit:read')) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }
    return NextResponse.json({ logs: demoStore.auditLogs });
  }

  if (path === '/settings') {
    return NextResponse.json({
      demoMode: true,
      dbDriver: 'vercel-serverless-demo',
      eventBusTransport: 'polling-sync',
      thresholds: demoStore.thresholds,
      simulationConfig: demoStore.simulationConfig,
      dataConnectors: {
        cctvAnalytics: { label: 'CCTV Crowd Density Analytics API', status: 'standby_adapter', mode: 'simulated' },
        iotSensors: { label: 'Gate & Ghat IoT Turnstile Telemetry', status: 'standby_adapter', mode: 'simulated' },
        officialFeed: { label: 'Official Mela Command Feed', status: 'disconnected', mode: 'demo_fallback' },
      },
      providerAdapters: demoStore.providerAdapters,
    });
  }

  if (path === '/facilities/adapters') {
    return NextResponse.json({ adapters: demoStore.providerAdapters });
  }

  if (path === '/facilities/export-csv') {
    const cat = req.nextUrl.searchParams.get('category') || 'all';
    const rows = demoStore.facilities.filter((f) => cat === 'all' || f.category === cat);
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['id', 'name', 'category', 'zoneId', 'address', 'latitude', 'longitude', 'status', 'verificationStatus', 'provenance', 'contact', 'hours'].join(',');
    const bodyLines = rows.map((r) =>
      [r.id, r.name, r.category, r.zoneId, r.address, r.latitude, r.longitude, r.status, r.verificationStatus, r.provenance, r.contact, r.hours].map(esc).join(','),
    );
    return new NextResponse([header, ...bodyLines].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="kumbh360-facilities-${cat}.csv"`,
      },
    });
  }

  if (path === '/facilities') {
    const sp = req.nextUrl.searchParams;
    const category = sp.get('category');
    const zoneId = sp.get('zoneId');
    const search = (sp.get('search') || '').trim().toLowerCase();
    const verification = sp.get('verification');
    const latQ = sp.get('lat') ? Number(sp.get('lat')) : null;
    const lngQ = sp.get('lng') ? Number(sp.get('lng')) : null;
    const radiusKm = sp.get('radiusKm') ? Number(sp.get('radiusKm')) : null;

    let items = demoStore.facilities.map((f) => ({
      ...f,
      distanceKm: latQ !== null && lngQ !== null ? haversineKm(latQ, lngQ, f.latitude, f.longitude) : undefined,
    }));

    if (category && category !== 'all') items = items.filter((f) => f.category === category);
    if (zoneId && zoneId !== 'all') items = items.filter((f) => f.zoneId === zoneId);
    if (verification && verification !== 'all') items = items.filter((f) => f.verificationStatus === verification);
    if (search) {
      items = items.filter(
        (f) =>
          f.name.toLowerCase().includes(search) ||
          f.address.toLowerCase().includes(search) ||
          f.category.toLowerCase().includes(search),
      );
    }
    if (radiusKm !== null && latQ !== null && lngQ !== null) {
      items = items.filter((f) => (f.distanceKm ?? 0) <= radiusKm);
    }
    if (latQ !== null && lngQ !== null) {
      items.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }

    return NextResponse.json({
      categories: facilitiesSeed.categories,
      facilities: items,
      total: items.length,
      demoMode: true,
    });
  }

  if (path === '/transport') {
    return NextResponse.json({
      demoMode: true,
      officialChannels: {
        website: 'https://citilinc.nmc.gov.in/',
        androidApp: 'https://play.google.com/store/search?q=CITILINC+Nashik&c=apps',
        iosApp: 'https://apps.apple.com/in/search?term=CITILINC%20Nashik',
        agency: 'Nashik Mahanagar Parivahan Mahamandal Ltd (NMPML / CITILINC)',
      },
      adapterReadiness: {
        gtfsStatic: 'standby_adapter',
        liveBusGpsEta: 'not_connected (no fabricated live ETAs shown)',
      },
      stops: demoStore.citilincStops,
      routes: demoStore.citilincRoutes,
    });
  }

  if (path === '/citizen-reports') {
    return NextResponse.json({ reports: demoStore.citizenReports, demoMode: true });
  }

  if (path === '/search') {
    const sp = req.nextUrl.searchParams;
    const rawQ = (sp.get('q') || '').trim().toLowerCase();
    const typeFilter = sp.get('type') || 'all';
    const latQ = sp.get('lat') ? Number(sp.get('lat')) : null;
    const lngQ = sp.get('lng') ? Number(sp.get('lng')) : null;

    const syn: Record<string, string[]> = {
      trauma: ['hospital', 'emergency_medical_centre', 'ambulance'],
      medical: ['hospital', 'emergency_medical_centre'],
      ambulance: ['hospital', 'emergency_medical_centre'],
      stay: ['hotel', 'guesthouse', 'lodge_dharamshala'],
      sleep: ['hotel', 'guesthouse', 'lodge_dharamshala'],
      food: ['restaurant'],
      eat: ['restaurant'],
      bus: ['citilinc_bus_stop'],
      police: ['police_station', 'police_assistance_booth'],
      water: ['drinking_water'],
      toilet: ['public_toilet'],
    };
    const expanded = [rawQ, ...(syn[rawQ] || [])].filter(Boolean);
    const matchText = (txt: string, cat = '') => {
      if (!rawQ) return true;
      const lower = txt.toLowerCase();
      return expanded.some((term) => lower.includes(term) || cat.toLowerCase().includes(term));
    };

    const results: Array<Record<string, unknown>> = [];
    if (typeFilter === 'all' || typeFilter === 'facility') {
      for (const f of demoStore.facilities) {
        if (matchText(`${f.name} ${f.address} ${f.category} ${JSON.stringify(f.meta)}`, f.category)) {
          results.push({
            id: f.id,
            entityType: 'facility',
            title: f.name,
            subtitle: `${f.category.replace(/_/g, ' ')} · ${f.address}`,
            category: f.category,
            latitude: f.latitude,
            longitude: f.longitude,
            status: f.status,
            verificationStatus: f.verificationStatus,
            distanceKm: latQ !== null && lngQ !== null ? haversineKm(latQ, lngQ, f.latitude, f.longitude) : null,
            href: f.category === 'citilinc_bus_stop' ? '/transport' : `/facilities?category=${f.category}`,
          });
        }
      }
    }
    if (typeFilter === 'all' || typeFilter === 'zone') {
      for (const z of demoStore.zones) {
        if (matchText(`${z.code} ${z.name} ${z.sector} ${z.description}`, 'zone')) {
          results.push({
            id: z.id,
            entityType: 'zone',
            title: `${z.code} · ${z.name}`,
            subtitle: `${z.sector} · Est. ${z.currentPopulation.toLocaleString('en-IN')} (${z.occupancyPct}%)`,
            category: 'zone',
            latitude: z.centroidLat,
            longitude: z.centroidLng,
            status: z.densityStatus,
            verificationStatus: 'SIMULATED_TELEMETRY',
            distanceKm: latQ !== null && lngQ !== null ? haversineKm(latQ, lngQ, z.centroidLat, z.centroidLng) : null,
            href: '/zones',
          });
        }
      }
    }
    if (typeFilter === 'all' || typeFilter === 'citilinc_stop') {
      for (const st of demoStore.citilincStops) {
        if (matchText(`${st.name} ${st.stopCode} ${st.accessibility}`, 'citilinc')) {
          results.push({
            id: st.id,
            entityType: 'citilinc_stop',
            title: `${st.stopCode} · ${st.name}`,
            subtitle: `CITILINC Transit Bay · ${st.accessibility}`,
            category: 'citilinc_bus_stop',
            latitude: st.latitude,
            longitude: st.longitude,
            status: st.status,
            verificationStatus: 'DEMONSTRATION_ONLY',
            distanceKm: latQ !== null && lngQ !== null ? haversineKm(latQ, lngQ, st.latitude, st.longitude) : null,
            href: '/transport',
          });
        }
      }
    }
    if (typeFilter === 'all' || typeFilter === 'incident') {
      for (const inc of demoStore.incidents) {
        if (matchText(`${inc.title} ${inc.description} ${inc.locationName} ${inc.type}`, inc.type)) {
          results.push({
            id: inc.id,
            entityType: 'incident',
            title: inc.title,
            subtitle: `${inc.locationName} · ${inc.respondingUnit}`,
            category: inc.type,
            latitude: inc.latitude,
            longitude: inc.longitude,
            status: inc.status,
            verificationStatus: 'SIMULATED_INCIDENT',
            distanceKm: latQ !== null && lngQ !== null ? haversineKm(latQ, lngQ, inc.latitude, inc.longitude) : null,
            href: '/incidents',
          });
        }
      }
    }

    if (latQ !== null && lngQ !== null) {
      results.sort((a, b) => Number(a.distanceKm ?? 999) - Number(b.distanceKm ?? 999));
    }
    return NextResponse.json({ results, total: results.length, query: rawQ, demoMode: true });
  }

  if (path === '/documents') {
    return NextResponse.json({ documents: demoStore.documents });
  }

  if (path === '/presentation/data') {
    return NextResponse.json(collectServerlessPresentationSnapshot());
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await context.params;
  const path = '/' + slug.join('/');
  const body = await req.json().catch(() => ({}));

  if (path === '/auth/login') {
    const found = demoStore.users.find(
      (u) => u.username === body.username && u.passwordPlainDemo === body.password,
    );
    if (!found) return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    if (found.status !== 'active') return NextResponse.json({ error: 'Account suspended' }, { status: 403 });
    found.lastLoginAt = new Date().toISOString();
    const token = demoStore.signUserToken(found);
    demoStore.addAudit(found, 'USER_LOGIN', 'user', found.id, { role: found.roleId });
    return NextResponse.json({ token, user: found, demoMode: true });
  }

  const user = demoStore.verifyUserToken(req.headers.get('authorization'));
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  if (path === '/auth/logout') {
    return NextResponse.json({ ok: true });
  }

  if (path === '/zones') {
    if (!hasPerm(user.permissions, 'zones:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const id = String(body.code || `Z-${Date.now().toString().slice(-3)}`).toUpperCase();
    const pop = Number(body.currentPopulation ?? Math.round(Number(body.capacity) * 0.35));
    const cap = Number(body.capacity);
    const occ = Number(((pop / cap) * 100).toFixed(1));
    const lat = Number(body.centroidLat);
    const lng = Number(body.centroidLng);
    const d = 0.0065;
    const z = {
      id,
      code: id,
      name: String(body.name),
      sector: String(body.sector),
      description: String(body.description),
      capacity: cap,
      currentPopulation: pop,
      occupancyPct: occ,
      densityPerSqm: Number(Math.max(0.6, (occ / 100) * 5.6).toFixed(2)),
      densityStatus: (occ >= 90 ? 'critical' : occ >= 75 ? 'high' : occ >= 50 ? 'moderate' : 'low') as any,
      incomingRatePerHr: 4500,
      outgoingRatePerHr: 4100,
      responsibleDepartment: String(body.responsibleDepartment),
      boundaryGeojson: {
        type: 'Polygon',
        coordinates: [[[lng - d, lat + d], [lng + d, lat + d], [lng + d, lat - d], [lng - d, lat - d], [lng - d, lat + d]]],
      },
      centroidLat: lat,
      centroidLng: lng,
      dataSource: 'SIMULATED_ADMIN_ZONE',
      confidence: 0.85,
      isSimulated: true,
      updatedAt: new Date().toISOString(),
    };
    demoStore.zones.push(z);
    demoStore.addAudit(user, 'ZONE_CREATED', 'zone', id);
    return NextResponse.json({ zone: z }, { status: 201 });
  }

  if (path === '/locations') {
    if (!hasPerm(user.permissions, 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const id = `LOC-${Date.now().toString().slice(-5)}`;
    const zone = demoStore.zones.find((z) => z.id === body.zoneId);
    const loc = {
      id,
      name: String(body.name),
      category: body.category,
      zoneId: body.zoneId || null,
      zoneName: zone?.name || null,
      address: String(body.address),
      latitude: Number(body.latitude),
      longitude: Number(body.longitude),
      status: body.status || 'operational',
      contactInfo: body.contactInfo || null,
      capacity: body.capacity ?? null,
      verificationStatus: 'DEMONSTRATION_ONLY',
      isSimulated: true,
      updatedAt: new Date().toISOString(),
    };
    demoStore.locations.push(loc);
    demoStore.addAudit(user, 'LOCATION_CREATED', 'location', id);
    return NextResponse.json({ location: loc }, { status: 201 });
  }

  if (path === '/alerts') {
    if (!hasPerm(user.permissions, 'alerts:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const id = `ALT-${Date.now().toString().slice(-5)}`;
    const zone = demoStore.zones.find((z) => z.id === body.zoneId);
    const now = new Date().toISOString();
    const alert = {
      id,
      title: String(body.title).startsWith('[SIMULATED]') ? String(body.title) : `[SIMULATED] ${body.title}`,
      description: String(body.description),
      category: body.category,
      severity: body.severity,
      status: 'active' as const,
      zoneId: body.zoneId || null,
      zoneName: zone?.name || null,
      locationName: String(body.locationName),
      latitude: zone?.centroidLat ?? null,
      longitude: zone?.centroidLng ?? null,
      responsibleDepartment: String(body.responsibleDepartment),
      assignedTo: null,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNotes: null,
      isSimulated: true,
      createdAt: now,
      updatedAt: now,
    };
    demoStore.alerts.unshift(alert);
    demoStore.addAudit(user, 'ALERT_CREATED', 'alert', id);
    return NextResponse.json({ alert }, { status: 201 });
  }

  const alertActionMatch = path.match(/^\/alerts\/([^/]+)\/(acknowledge|assign|resolve|sop)$/);
  if (alertActionMatch) {
    const [, alertId, action] = alertActionMatch;
    const alert = demoStore.alerts.find((a) => a.id === alertId);
    if (!alert) return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
    const now = new Date().toISOString();

    if (action === 'acknowledge') {
      if (!hasPerm(user.permissions, 'alerts:ack', 'alerts:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      if (alert.status === 'active') alert.status = 'acknowledged';
      alert.acknowledgedBy = user.username;
      alert.acknowledgedAt = now;
      alert.updatedAt = now;
      demoStore.addAudit(user, 'ALERT_ACKNOWLEDGED', 'alert', alertId);
      return NextResponse.json({ alert });
    }
    if (!hasPerm(user.permissions, 'alerts:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    if (action === 'assign') {
      alert.status = 'assigned';
      alert.assignedTo = String(body.assignedTo || 'Unit Alpha');
      alert.updatedAt = now;
      demoStore.addAudit(user, 'ALERT_ASSIGNED', 'alert', alertId);
      return NextResponse.json({ alert });
    }
    if (action === 'resolve') {
      alert.status = 'resolved';
      alert.resolvedBy = user.username;
      alert.resolvedAt = now;
      alert.resolutionNotes = String(body.resolutionNotes || 'Resolved');
      alert.updatedAt = now;
      demoStore.addAudit(user, 'ALERT_RESOLVED', 'alert', alertId);
      return NextResponse.json({ alert });
    }
    if (action === 'sop') {
      const directive =
        body.playbook === 'NDRF_EMS_DISPATCH'
          ? 'SOP-02: Rapid Response & Medical Extraction Dispatched (Demo)'
          : 'SOP-01: Sector Gate Inflow Throttling Activated (Demo)';
      if (alert.status !== 'resolved') alert.status = 'assigned';
      alert.assignedTo = directive;
      alert.updatedAt = now;
      demoStore.addAudit(user, `SOP_EXECUTED_${body.playbook}`, 'alert', alertId);
      return NextResponse.json({ alert, directive });
    }
  }

  if (path === '/incidents') {
    if (!hasPerm(user.permissions, 'incidents:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const id = `INC-${Date.now().toString().slice(-4)}`;
    const zone = demoStore.zones.find((z) => z.id === body.zoneId);
    const now = new Date().toISOString();
    const inc = {
      id,
      alertId: null,
      title: String(body.title).startsWith('[SIMULATED]') ? String(body.title) : `[SIMULATED] ${body.title}`,
      description: String(body.description),
      type: body.type,
      severity: body.severity,
      status: 'open' as const,
      zoneId: body.zoneId || null,
      zoneName: zone?.name || null,
      locationName: String(body.locationName),
      latitude: zone?.centroidLat ?? 20.0065,
      longitude: zone?.centroidLng ?? 73.7925,
      respondingUnit: String(body.respondingUnit),
      assignedOfficer: body.assignedOfficer || null,
      isSimulated: true,
      reportedAt: now,
      updatedAt: now,
    };
    demoStore.incidents.unshift(inc);
    demoStore.addAudit(user, 'INCIDENT_CREATED', 'incident', id);
    return NextResponse.json({ incident: inc }, { status: 201 });
  }

  if (path === '/users') {
    if (!hasPerm(user.permissions, '*')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const role = demoStore.roles.find((r) => r.id === body.roleId) || demoStore.roles[2];
    const u = {
      id: `USR-${Date.now().toString().slice(-4)}`,
      username: String(body.username),
      fullName: String(body.fullName),
      email: String(body.email),
      roleId: body.roleId as RoleId,
      roleName: role.name,
      permissions: role.permissions,
      department: String(body.department),
      assignedZoneId: null,
      status: 'active' as const,
      passwordPlainDemo: String(body.password),
      lastLoginAt: null,
    };
    demoStore.users.push(u);
    demoStore.addAudit(user, 'USER_CREATED', 'user', u.id);
    return NextResponse.json({ user: u }, { status: 201 });
  }

  if (path === '/settings/simulation/tick') {
    const res = demoStore.runTick();
    demoStore.addAudit(user, 'SIMULATION_MANUAL_TICK', 'system', 'simulator');
    return NextResponse.json({ ok: true, ...res });
  }

  if (path === '/settings/simulation/drill') {
    const now = new Date().toISOString();
    const z = demoStore.zones[0];
    if (z) {
      z.currentPopulation = Math.round(z.capacity * 0.94);
      z.occupancyPct = 94.0;
      z.densityStatus = 'critical';
      z.updatedAt = now;
    }
    const alertId = `ALT-DRL-${Date.now().toString().slice(-4)}`;
    demoStore.alerts.unshift({
      id: alertId,
      title: `Surge Drill: Critical Density at ${z?.name || 'Ramkund Ghat'} (Simulated)`,
      description: 'Simulated surge drill triggered from Command Operations console.',
      category: 'critical_density',
      severity: 'critical',
      status: 'active',
      zoneId: z?.id || 'Z-01',
      zoneName: z?.name || 'Ramkund Ghat Core',
      locationName: z?.name || 'Ramkund Ghat Core',
      latitude: z?.centroidLat ?? 20.0085,
      longitude: z?.centroidLng ?? 73.7921,
      responsibleDepartment: 'ICCC Crowd Response',
      assignedTo: null,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNotes: null,
      isSimulated: true,
      createdAt: now,
      updatedAt: now,
    });
    demoStore.addAudit(user, 'SURGE_DRILL_TRIGGERED', 'alert', alertId);
    return NextResponse.json({ ok: true, alertId });
  }

  if (path === '/facilities/import-csv') {
    if (!hasPerm(user.permissions, 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const csvText = String(body.csvText || '').trim();
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return NextResponse.json({ error: 'CSV requires a header row and at least one record' }, { status: 400 });
    const headers = parseCsvRow(lines[0]).map((h) => h.toLowerCase());
    let imported = 0;
    let skipped = 0;
    const now = new Date().toISOString();
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvRow(lines[i]);
      const getCol = (k: string) => {
        const idx = headers.indexOf(k);
        return idx >= 0 ? cols[idx] || '' : '';
      };
      const name = getCol('name');
      const category = (getCol('category') || 'tourist_info') as FacilityCategory16;
      const lat = Number(getCol('latitude'));
      const lng = Number(getCol('longitude'));
      if (!name || Number.isNaN(lat) || Number.isNaN(lng)) {
        skipped++;
        continue;
      }
      const dup = demoStore.facilities.find(
        (f) => f.name.toLowerCase() === name.toLowerCase() || haversineKm(f.latitude, f.longitude, lat, lng) < 0.03,
      );
      if (dup) {
        skipped++;
        continue;
      }
      const id = `FAC-${Date.now().toString().slice(-5)}-${i}`;
      demoStore.facilities.unshift({
        id,
        name,
        category,
        zoneId: getCol('zoneid') || null,
        zoneName: null,
        address: getCol('address') || 'Nashik Mela Sector (CSV Imported)',
        latitude: lat,
        longitude: lng,
        status: getCol('status') || 'operational',
        verificationStatus: 'PENDING_VERIFICATION',
        provenance: 'CSV_BULK_IMPORT',
        contact: getCol('contact') || null,
        hours: getCol('hours') || null,
        meta: {},
        isSimulated: false,
        verifiedAt: null,
        updatedAt: now,
      });
      imported++;
    }
    demoStore.addAudit(user, 'FACILITIES_CSV_IMPORTED', 'facility', null, { imported, skipped });
    return NextResponse.json({ imported, skipped });
  }

  if (path === '/facilities/osm-sync') {
    if (!hasPerm(user.permissions, 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const now = new Date().toISOString();
    const adapter = demoStore.providerAdapters.find((a) => a.id === 'ADP-05');
    if (adapter) adapter.lastSyncAt = now;
    try {
      const query = '[out:json][timeout:8];node(around:3500,20.0085,73.7921)["amenity"~"hospital|police|fire_station|drinking_water|toilets"];out 10;';
      const resp = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        body: `data=${encodeURIComponent(query)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as { elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }> };
      const elements = json.elements || [];
      let added = 0;
      for (const el of elements) {
        const name = el.tags?.name;
        if (!name || !el.lat || !el.lon) continue;
        const dup = demoStore.facilities.find((f) => haversineKm(f.latitude, f.longitude, el.lat, el.lon) < 0.03);
        if (dup) continue;
        const am = el.tags?.amenity || 'hospital';
        const catMap: Record<string, FacilityCategory16> = {
          hospital: 'hospital',
          police: 'police_station',
          fire_station: 'fire_station',
          drinking_water: 'drinking_water',
          toilets: 'public_toilet',
        };
        demoStore.facilities.unshift({
          id: `OSM-${el.id}`,
          name,
          category: catMap[am] || 'tourist_info',
          zoneId: 'Z-01',
          zoneName: 'Ramkund Ghat Core',
          address: el.tags?.['addr:street'] || 'Nashik OpenStreetMap Synced Coordinate',
          latitude: el.lat,
          longitude: el.lon,
          status: 'operational',
          verificationStatus: 'OSM_OVERPASS_SYNCED',
          provenance: 'OPENSTREETMAP_OVERPASS_API',
          contact: null,
          hours: el.tags?.opening_hours || null,
          meta: { osmId: el.id },
          isSimulated: false,
          verifiedAt: now,
          updatedAt: now,
        });
        added++;
      }
      demoStore.addAudit(user, 'OSM_OVERPASS_SYNC', 'adapter', 'ADP-05', { fetched: elements.length, added });
      return NextResponse.json({ source: 'overpass-api.de', fetched: elements.length, added, syncedAt: now });
    } catch {
      demoStore.addAudit(user, 'OSM_OVERPASS_SYNC_FALLBACK', 'adapter', 'ADP-05', { fallback: true });
      return NextResponse.json({ source: 'overpass-standby-fallback', fetched: 0, added: 0, note: 'Overpass upstream rate-limited or unreachable; existing dataset preserved', syncedAt: now });
    }
  }

  if (path === '/facilities') {
    if (!hasPerm(user.permissions, 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const id = `FAC-${Date.now().toString().slice(-5)}`;
    const now = new Date().toISOString();
    const z = demoStore.zones.find((x) => x.id === body.zoneId);
    const created = {
      id,
      name: String(body.name || 'Unnamed Facility'),
      category: (body.category || 'tourist_info') as FacilityCategory16,
      zoneId: body.zoneId || null,
      zoneName: z?.name || null,
      address: String(body.address || 'Nashik Sector'),
      latitude: Number(body.latitude || 20.0085),
      longitude: Number(body.longitude || 73.7921),
      status: String(body.status || 'operational'),
      verificationStatus: String(body.verificationStatus || 'DEMONSTRATION_ONLY'),
      provenance: 'MANUAL_ADMIN_ENTRY',
      contact: body.contact ? String(body.contact) : null,
      hours: body.hours ? String(body.hours) : null,
      meta: body.meta || {},
      isSimulated: true,
      verifiedAt: null,
      updatedAt: now,
    };
    demoStore.facilities.unshift(created);
    demoStore.addAudit(user, 'FACILITY_CREATED', 'facility', id);
    return NextResponse.json({ facility: created }, { status: 201 });
  }

  if (path === '/transport/stops') {
    if (!hasPerm(user.permissions, 'transport:write', 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const now = new Date().toISOString();
    const id = `FAC-STOP-${Date.now().toString().slice(-4)}`;
    const stop = {
      id,
      facilityId: id,
      stopCode: String(body.stopCode || `NMP-${110 + demoStore.citilincStops.length}`),
      name: String(body.name || 'CITILINC Demo Bay'),
      latitude: Number(body.latitude || 20.0085),
      longitude: Number(body.longitude || 73.7921),
      shelter: Boolean(body.shelter ?? true),
      accessibility: String(body.accessibility || 'Standard bay'),
      status: 'operational',
      updatedAt: now,
    };
    demoStore.citilincStops.push(stop);
    demoStore.facilities.unshift({
      id,
      name: stop.name,
      category: 'citilinc_bus_stop',
      zoneId: 'Z-01',
      zoneName: 'Ramkund Ghat Core',
      address: 'CITILINC Stop Registered via Command Console',
      latitude: stop.latitude,
      longitude: stop.longitude,
      status: 'operational',
      verificationStatus: 'DEMONSTRATION_ONLY',
      provenance: 'ADMIN_TRANSIT_ENTRY',
      contact: null,
      hours: '05:00 – 23:30 (Demo)',
      meta: { shelter: stop.shelter, accessibility: stop.accessibility },
      isSimulated: true,
      verifiedAt: null,
      updatedAt: now,
    });
    demoStore.addAudit(user, 'CITILINC_STOP_CREATED', 'citilinc_stop', id);
    return NextResponse.json({ stop }, { status: 201 });
  }

  if (path === '/transport/routes') {
    if (!hasPerm(user.permissions, 'transport:write', 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const now = new Date().toISOString();
    const id = `R-${Date.now().toString().slice(-4)}`;
    const sIds: string[] = Array.isArray(body.stopIds) ? body.stopIds : [];
    const route = {
      id,
      code: String(body.code || `CITILINC-${id}`),
      name: String(body.name || 'New Mela Corridor'),
      corridor: String(body.corridor || 'Nashik – Mela Axis'),
      frequencyNote: String(body.frequencyNote || 'Scheduled shuttle (live GPS feed pending)'),
      status: 'active',
      updatedAt: now,
      stops: sIds
        .map((sid, idx) => {
          const st = demoStore.citilincStops.find((x) => x.id === sid);
          if (!st) return null;
          return { stopId: st.id, stopCode: st.stopCode, name: st.name, latitude: st.latitude, longitude: st.longitude, sequenceOrder: idx + 1 };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    };
    demoStore.citilincRoutes.push(route);
    demoStore.addAudit(user, 'CITILINC_ROUTE_CREATED', 'citilinc_route', id);
    return NextResponse.json({ route }, { status: 201 });
  }

  if (path === '/citizen-reports') {
    const now = new Date().toISOString();
    const id = `CIT-${Date.now().toString().slice(-4)}`;
    const z = demoStore.zones.find((x) => x.id === body.zoneId);
    const report = {
      id,
      title: String(body.title || 'Citizen Report'),
      category: String(body.category || 'general'),
      description: String(body.description || ''),
      zoneId: body.zoneId || null,
      zoneName: z?.name || null,
      locationName: String(body.locationName || 'Nashik Mela Precinct'),
      latitude: body.latitude ? Number(body.latitude) : 20.0085,
      longitude: body.longitude ? Number(body.longitude) : 73.7921,
      reporterAlias: String(body.reporterAlias || 'Citizen / Volunteer Desk'),
      status: 'submitted' as const,
      assignedUnit: null,
      isSimulated: true,
      createdAt: now,
      updatedAt: now,
    };
    demoStore.citizenReports.unshift(report);
    demoStore.addAudit(user, 'CITIZEN_REPORT_SUBMITTED', 'citizen_report', id);
    return NextResponse.json({ report }, { status: 201 });
  }

  if (path === '/documents/analyze') {
    const filename = String(body.filename || body.fileName || 'uploaded-doc.txt').trim();
    const content = String(body.content || '');
    const byteSize = Number(body.byteSize || content.length);
    const ext = filename.split('.').pop()?.toLowerCase() || 'txt';
    const cleanText = content.replace(/[^\x20-\x7E\r\n]/g, ' ').trim();
    const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 3);
    const sections =
      lines.length > 0
        ? lines.slice(0, 8).map((line, i) => ({ heading: `Section ${i + 1}`, excerpt: line.slice(0, 220) }))
        : [{ heading: 'Document Container', excerpt: `Uploaded ${filename} (${ext.toUpperCase()}, ${byteSize} bytes). Ready for OCR adapter.` }];
    const summary =
      lines.length > 0
        ? `Extracted ${lines.length} readable lines from ${filename} (${ext.toUpperCase()}). Key topics: ${lines.slice(0, 2).join(' • ').slice(0, 180)}`
        : `Ingested ${filename} (${ext.toUpperCase()}, ${byteSize} bytes) for grounded inspection.`;
    const docItem = {
      id: `DOC-${Date.now().toString().slice(-5)}`,
      filename,
      fileType: ext,
      byteSize,
      summary,
      extractedSections: sections,
      uploadedBy: user.username,
      createdAt: new Date().toISOString(),
    };
    demoStore.documents.unshift(docItem);
    demoStore.addAudit(user, 'DOCUMENT_ANALYZED', 'document', docItem.id);
    return NextResponse.json({ document: docItem }, { status: 201 });
  }

  if (path === '/documents/ask') {
    const doc = demoStore.documents.find((d) => d.id === body.documentId);
    if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    const qWords = String(body.question || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    const matched = doc.extractedSections.filter((s) => qWords.some((w) => s.excerpt.toLowerCase().includes(w)));
    const answer =
      matched.length > 0
        ? `Grounded match in ${doc.filename}: ${matched.map((m) => `[${m.heading}] "${m.excerpt}"`).join(' | ')}`
        : `No exact section matched in ${doc.filename}. Document summary: ${doc.summary}`;
    return NextResponse.json({ answer, matchedSections: matched });
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function PUT(req: NextRequest, context: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await context.params;
  const path = '/' + slug.join('/');
  const body = await req.json().catch(() => ({}));
  const user = demoStore.verifyUserToken(req.headers.get('authorization'));
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  if (path === '/density/thresholds') {
    if (!hasPerm(user.permissions, 'density:config')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    demoStore.thresholds = { ...demoStore.thresholds, ...body };
    demoStore.reclassifyAllZones();
    demoStore.addAudit(user, 'DENSITY_THRESHOLDS_UPDATED', 'settings', 'density_thresholds');
    return NextResponse.json({ thresholds: demoStore.thresholds, updatedAt: new Date().toISOString() });
  }

  if (path === '/settings/simulation') {
    if (!hasPerm(user.permissions, '*', 'density:config')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    demoStore.simulationConfig = { ...demoStore.simulationConfig, ...body, demoMode: true };
    demoStore.addAudit(user, 'SIMULATION_CONFIG_UPDATED', 'settings', 'simulation_config');
    return NextResponse.json({ simulationConfig: demoStore.simulationConfig });
  }

  const zoneMatch = path.match(/^\/zones\/([^/]+)$/);
  if (zoneMatch) {
    if (!hasPerm(user.permissions, 'zones:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const z = demoStore.zones.find((x) => x.id === zoneMatch[1]);
    if (!z) return NextResponse.json({ error: 'Zone not found' }, { status: 404 });
    Object.assign(z, {
      name: body.name ?? z.name,
      sector: body.sector ?? z.sector,
      description: body.description ?? z.description,
      capacity: body.capacity ?? z.capacity,
      currentPopulation: body.currentPopulation ?? z.currentPopulation,
      responsibleDepartment: body.responsibleDepartment ?? z.responsibleDepartment,
      updatedAt: new Date().toISOString(),
    });
    z.occupancyPct = Number(((z.currentPopulation / z.capacity) * 100).toFixed(1));
    demoStore.reclassifyAllZones();
    demoStore.addAudit(user, 'ZONE_UPDATED', 'zone', z.id);
    return NextResponse.json({ zone: z });
  }

  const locMatch = path.match(/^\/locations\/([^/]+)$/);
  if (locMatch) {
    if (!hasPerm(user.permissions, 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const l = demoStore.locations.find((x) => x.id === locMatch[1]);
    if (!l) return NextResponse.json({ error: 'Location not found' }, { status: 404 });
    Object.assign(l, { ...body, updatedAt: new Date().toISOString() });
    demoStore.addAudit(user, 'LOCATION_UPDATED', 'location', l.id);
    return NextResponse.json({ location: l });
  }

  const facMatch = path.match(/^\/facilities\/([^/]+)$/);
  if (facMatch) {
    if (!hasPerm(user.permissions, 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const f = demoStore.facilities.find((x) => x.id === facMatch[1]);
    if (!f) return NextResponse.json({ error: 'Facility not found' }, { status: 404 });
    Object.assign(f, {
      name: body.name ?? f.name,
      category: body.category ?? f.category,
      address: body.address ?? f.address,
      zoneId: body.zoneId !== undefined ? body.zoneId : f.zoneId,
      latitude: body.latitude !== undefined ? Number(body.latitude) : f.latitude,
      longitude: body.longitude !== undefined ? Number(body.longitude) : f.longitude,
      status: body.status ?? f.status,
      contact: body.contact !== undefined ? body.contact : f.contact,
      hours: body.hours !== undefined ? body.hours : f.hours,
      updatedAt: new Date().toISOString(),
    });
    demoStore.addAudit(user, 'FACILITY_UPDATED', 'facility', f.id);
    return NextResponse.json({ facility: f });
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await context.params;
  const path = '/' + slug.join('/');
  const body = await req.json().catch(() => ({}));
  const user = demoStore.verifyUserToken(req.headers.get('authorization'));
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  const incMatch = path.match(/^\/incidents\/([^/]+)\/status$/);
  if (incMatch) {
    if (!hasPerm(user.permissions, 'incidents:update', 'incidents:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const inc = demoStore.incidents.find((x) => x.id === incMatch[1]);
    if (!inc) return NextResponse.json({ error: 'Incident not found' }, { status: 404 });
    inc.status = body.status ?? inc.status;
    inc.updatedAt = new Date().toISOString();
    demoStore.addAudit(user, 'INCIDENT_STATUS_UPDATED', 'incident', inc.id);
    return NextResponse.json({ incident: inc });
  }

  const usrMatch = path.match(/^\/users\/([^/]+)$/);
  if (usrMatch) {
    if (!hasPerm(user.permissions, '*')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const u = demoStore.users.find((x) => x.id === usrMatch[1]);
    if (!u) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    if (body.status) u.status = body.status;
    if (body.roleId) {
      u.roleId = body.roleId;
      const roleDef = demoStore.roles.find((r) => r.id === body.roleId);
      if (roleDef) {
        u.roleName = roleDef.name;
        u.permissions = roleDef.permissions;
      }
    }
    demoStore.addAudit(user, 'USER_UPDATED', 'user', u.id);
    return NextResponse.json({ ok: true });
  }

  const facVerifyMatch = path.match(/^\/facilities\/([^/]+)\/verify$/);
  if (facVerifyMatch) {
    if (!hasPerm(user.permissions, 'facilities:verify', 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const f = demoStore.facilities.find((x) => x.id === facVerifyMatch[1]);
    if (!f) return NextResponse.json({ error: 'Facility not found' }, { status: 404 });
    f.verificationStatus = String(body.verificationStatus || 'VERIFIED');
    f.verifiedAt = new Date().toISOString();
    f.updatedAt = new Date().toISOString();
    demoStore.addAudit(user, 'FACILITY_VERIFIED', 'facility', f.id, { verificationStatus: f.verificationStatus });
    return NextResponse.json({ facility: f });
  }

  const citMatch = path.match(/^\/citizen-reports\/([^/]+)$/);
  if (citMatch) {
    if (!hasPerm(user.permissions, 'citizen_reports:triage', 'incidents:write', 'incidents:update')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const r = demoStore.citizenReports.find((x) => x.id === citMatch[1]);
    if (!r) return NextResponse.json({ error: 'Citizen report not found' }, { status: 404 });
    if (body.status) r.status = body.status;
    if (body.assignedUnit !== undefined) r.assignedUnit = body.assignedUnit;
    r.updatedAt = new Date().toISOString();
    demoStore.addAudit(user, 'CITIZEN_REPORT_UPDATED', 'citizen_report', r.id, { status: r.status });
    return NextResponse.json({ report: r });
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await context.params;
  const path = '/' + slug.join('/');
  const user = demoStore.verifyUserToken(req.headers.get('authorization'));
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  const zoneMatch = path.match(/^\/zones\/([^/]+)$/);
  if (zoneMatch) {
    if (!hasPerm(user.permissions, 'zones:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    demoStore.zones = demoStore.zones.filter((z) => z.id !== zoneMatch[1]);
    demoStore.addAudit(user, 'ZONE_DELETED', 'zone', zoneMatch[1]);
    return NextResponse.json({ deleted: true, id: zoneMatch[1] });
  }

  const locMatch = path.match(/^\/locations\/([^/]+)$/);
  if (locMatch) {
    if (!hasPerm(user.permissions, 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    demoStore.locations = demoStore.locations.filter((l) => l.id !== locMatch[1]);
    demoStore.addAudit(user, 'LOCATION_DELETED', 'location', locMatch[1]);
    return NextResponse.json({ deleted: true, id: locMatch[1] });
  }

  const facMatch = path.match(/^\/facilities\/([^/]+)$/);
  if (facMatch) {
    if (!hasPerm(user.permissions, 'facilities:write', 'locations:write')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    demoStore.facilities = demoStore.facilities.filter((f) => f.id !== facMatch[1]);
    demoStore.addAudit(user, 'FACILITY_DELETED', 'facility', facMatch[1]);
    return NextResponse.json({ deleted: true, id: facMatch[1] });
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
