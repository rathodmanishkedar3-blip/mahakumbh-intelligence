import { NextRequest, NextResponse } from 'next/server';
import { demoStore } from '@/lib/serverlessStore';
import type { RoleId } from '@/types';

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
      `# MAHAKUMBH INTELLIGENCE - DEMO MODE EXPORT (${new Date().toISOString()})`,
      headers.join(','),
      ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="mahakumbh-simulated-${type}.csv"`,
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
    });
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
    if (body.roleId) u.roleId = body.roleId;
    demoStore.addAudit(user, 'USER_UPDATED', 'user', u.id);
    return NextResponse.json({ ok: true });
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

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
