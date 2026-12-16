import fs from 'fs';
import path from 'path';
import { getDb } from './db.js';
import { env } from '../config/env.js';
import { hashPassword } from '../utils/crypto.js';
import { DensityLevel, DensityThresholds } from '../types/domain.js';

export const DEFAULT_THRESHOLDS: DensityThresholds = {
  lowMaxPct: 50,
  moderateMaxPct: 75,
  highMaxPct: 90,
  criticalMinPct: 90,
  warningSqmDensity: 3.5,
  criticalSqmDensity: 5.0,
};

export function classifyDensity(occupancyPct: number, thresholds: DensityThresholds = DEFAULT_THRESHOLDS): DensityLevel {
  if (occupancyPct >= thresholds.criticalMinPct) return 'critical';
  if (occupancyPct >= thresholds.moderateMaxPct) return 'high';
  if (occupancyPct >= thresholds.lowMaxPct) return 'moderate';
  return 'low';
}

function computePolygonCentroid(coords: number[][]): { lat: number; lng: number } {
  const ring = coords.slice(0, -1);
  if (ring.length === 0) return { lat: 20.006, lng: 73.792 };
  const sum = ring.reduce(
    (acc, pt) => ({ lng: acc.lng + pt[0], lat: acc.lat + pt[1] }),
    { lng: 0, lat: 0 },
  );
  return {
    lat: Number((sum.lat / ring.length).toFixed(6)),
    lng: Number((sum.lng / ring.length).toFixed(6)),
  };
}

export function ensureSeeded(force = false): void {
  const db = getDb();
  const roleCount = (db.prepare('SELECT COUNT(*) as c FROM roles').get() as { c: number }).c;
  if (roleCount > 0 && !force) {
    ensureExpansionSeeded();
    return;
  }

  const now = new Date().toISOString();

  if (force) {
    db.exec(`
      DELETE FROM audit_logs;
      DELETE FROM incidents;
      DELETE FROM alerts;
      DELETE FROM crowd_flow_observations;
      DELETE FROM density_observations;
      DELETE FROM population_observations;
      DELETE FROM locations;
      DELETE FROM zones;
      DELETE FROM users;
      DELETE FROM roles;
      DELETE FROM system_settings;
    `);
  }

  // 1. Roles
  const insertRole = db.prepare(
    'INSERT OR IGNORE INTO roles (id, name, description, permissions_json, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const roles = [
    [
      'super_admin',
      'Super Administrator',
      'Full platform governance, RBAC user administration, system configuration, and Mela command controls.',
      JSON.stringify(['*']),
    ],
    [
      'command_admin',
      'Command Center Administrator',
      'Operational control over zones, infrastructure locations, alerts, incidents, thresholds, and analytics exports.',
      JSON.stringify([
        'dashboard:read',
        'gis:read',
        'population:read',
        'density:read',
        'density:config',
        'movement:read',
        'locations:write',
        'zones:write',
        'alerts:write',
        'incidents:write',
        'analytics:export',
        'audit:read',
      ]),
    ],
    [
      'zone_officer',
      'Zone Officer',
      'Manage sector infrastructure status, acknowledge zone alerts, and update field incident status.',
      JSON.stringify([
        'dashboard:read',
        'gis:read',
        'population:read',
        'density:read',
        'movement:read',
        'locations:write',
        'alerts:ack',
        'incidents:update',
      ]),
    ],
    [
      'emergency_operator',
      'Emergency Response Operator',
      'Create, acknowledge, assign, dispatch, and resolve live operational alerts and field incidents.',
      JSON.stringify([
        'dashboard:read',
        'gis:read',
        'population:read',
        'density:read',
        'movement:read',
        'alerts:write',
        'incidents:write',
      ]),
    ],
    [
      'observer',
      'Read-only Observer',
      'Situational awareness read-only access across GIS command map, crowd metrics, and analytical views.',
      JSON.stringify([
        'dashboard:read',
        'gis:read',
        'population:read',
        'density:read',
        'movement:read',
        'analytics:read',
      ]),
    ],
  ];

  for (const r of roles) {
    insertRole.run(r[0], r[1], r[2], r[3], now);
  }

  // 2. Demo Users (passwords hashed with scrypt, never plaintext)
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users
    (id, username, full_name, email, password_hash, role_id, department, assigned_zone_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoUsers = [
    [
      'USR-001',
      'superadmin',
      'Dr. Arvind Deshmukh (Demo)',
      'superadmin@simhastha2027.demo',
      hashPassword('KumbhAdmin@2027'),
      'super_admin',
      'Mela Authority Apex Directorate',
      null,
      'active',
    ],
    [
      'USR-002',
      'iccc_commander',
      'Meera Kulkarni (Demo)',
      'commander@simhastha2027.demo',
      hashPassword('Command@2027'),
      'command_admin',
      'Integrated Command & Control Centre',
      null,
      'active',
    ],
    [
      'USR-003',
      'zone_ramkund',
      'Inspector Rajesh Patil (Demo)',
      'ramkund.officer@simhastha2027.demo',
      hashPassword('ZoneOps@2027'),
      'zone_officer',
      'Nashik Riverfront Sector Ops',
      'Z-01',
      'active',
    ],
    [
      'USR-004',
      'ems_dispatch',
      'Dr. Sneha Joshi (Demo)',
      'emergency@simhastha2027.demo',
      hashPassword('Rescue@2027'),
      'emergency_operator',
      'Emergency Medical & Fire Dispatch',
      null,
      'active',
    ],
    [
      'USR-005',
      'observer_desk',
      'State Monitoring Desk (Demo)',
      'observer@simhastha2027.demo',
      hashPassword('Observe@2027'),
      'observer',
      'State Disaster Management Cell',
      null,
      'active',
    ],
  ];

  for (const u of demoUsers) {
    insertUser.run(u[0], u[1], u[2], u[3], u[4], u[5], u[6], u[7], u[8], now);
  }

  // 3. Zones from geo-data/zones.geojson
  const zonesFile = path.join(env.geoDataDir, 'zones.geojson');
  const zonesGeo = JSON.parse(fs.readFileSync(zonesFile, 'utf8')) as {
    features: Array<{
      properties: {
        id: string;
        code: string;
        name: string;
        sector: string;
        description: string;
        capacity: number;
        responsibleDepartment: string;
      };
      geometry: { type: 'Polygon'; coordinates: number[][][] };
    }>;
  };

  const baselinePopulations: Record<string, { pop: number; inRate: number; outRate: number; densitySqm: number }> = {
    'Z-01': { pop: 261000, inRate: 24500, outRate: 18200, densitySqm: 5.4 }, // Critical (~93%)
    'Z-02': { pop: 174000, inRate: 14200, outRate: 12900, densitySqm: 4.1 }, // High (~83%)
    'Z-03': { pop: 215000, inRate: 16800, outRate: 15100, densitySqm: 2.7 }, // Moderate (~61%)
    'Z-04': { pop: 138000, inRate: 9400, outRate: 8800, densitySqm: 1.8 },  // Low (~43%)
    'Z-05': { pop: 149000, inRate: 19200, outRate: 16500, densitySqm: 3.9 }, // High (~78%)
    'Z-06': { pop: 79000, inRate: 6200, outRate: 5400, densitySqm: 1.5 },   // Low (~45%)
    'Z-07': { pop: 147500, inRate: 11800, outRate: 9400, densitySqm: 5.2 }, // Critical (~92%)
    'Z-08': { pop: 84000, inRate: 10500, outRate: 9900, densitySqm: 2.3 },  // Moderate (~60%)
  };

  const insertZone = db.prepare(`
    INSERT OR IGNORE INTO zones (
      id, code, name, sector, description, capacity, current_population,
      occupancy_pct, density_per_sqm, density_status, incoming_rate_per_hr,
      outgoing_rate_per_hr, responsible_department, boundary_geojson,
      centroid_lat, centroid_lng, data_source, confidence, is_simulated, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const feat of zonesGeo.features) {
    const p = feat.properties;
    const base = baselinePopulations[p.id] || {
      pop: Math.round(p.capacity * 0.55),
      inRate: 8000,
      outRate: 7500,
      densitySqm: 2.2,
    };
    const occPct = Number(((base.pop / p.capacity) * 100).toFixed(1));
    const densityStatus = classifyDensity(occPct);
    const centroid = computePolygonCentroid(feat.geometry.coordinates[0]);

    insertZone.run(
      p.id,
      p.code,
      p.name,
      p.sector,
      p.description,
      p.capacity,
      base.pop,
      occPct,
      base.densitySqm,
      densityStatus,
      base.inRate,
      base.outRate,
      p.responsibleDepartment,
      JSON.stringify(feat.geometry),
      centroid.lat,
      centroid.lng,
      'SIMULATED_TELEMETRY',
      0.86,
      1,
      now,
    );
  }

  // 4. Important Locations from geo-data/locations.geojson
  const locsFile = path.join(env.geoDataDir, 'locations.geojson');
  const locsGeo = JSON.parse(fs.readFileSync(locsFile, 'utf8')) as {
    features: Array<{
      properties: {
        id: string;
        name: string;
        category: string;
        zoneId: string;
        address: string;
        status: string;
        contactInfo: string;
        capacity: number;
        verificationStatus: string;
      };
      geometry: { type: 'Point'; coordinates: [number, number] };
    }>;
  };

  const insertLocation = db.prepare(`
    INSERT OR IGNORE INTO locations (
      id, name, category, zone_id, address, latitude, longitude,
      status, contact_info, capacity, verification_status, is_simulated, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const feat of locsGeo.features) {
    const p = feat.properties;
    const [lng, lat] = feat.geometry.coordinates;
    insertLocation.run(
      p.id,
      p.name,
      p.category,
      p.zoneId,
      p.address,
      lat,
      lng,
      p.status,
      p.contactInfo,
      p.capacity,
      p.verificationStatus || 'DEMONSTRATION_ONLY',
      1,
      now,
    );
  }

  // 5. Historical simulated observations (last 12 hours at 1-hour steps)
  const insertPopObs = db.prepare(`
    INSERT INTO population_observations (
      zone_id, estimated_population, capacity, occupancy_pct,
      incoming_rate_per_hr, outgoing_rate_per_hr, data_source, confidence, is_simulated, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertDenObs = db.prepare(`
    INSERT INTO density_observations (
      zone_id, density_per_sqm, density_level, congestion_index,
      data_source, confidence, is_simulated, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const nowMs = Date.now();
  for (let h = 11; h >= 0; h--) {
    const ts = new Date(nowMs - h * 3600 * 1000).toISOString();
    const waveFactor = 0.78 + 0.22 * Math.sin(((11 - h) / 11) * Math.PI * 0.85);
    for (const feat of zonesGeo.features) {
      const p = feat.properties;
      const base = baselinePopulations[p.id] || {
        pop: Math.round(p.capacity * 0.55),
        inRate: 8000,
        outRate: 7500,
        densitySqm: 2.2,
      };
      const estPop = Math.min(Math.round(p.capacity * 0.99), Math.round(base.pop * waveFactor));
      const occPct = Number(((estPop / p.capacity) * 100).toFixed(1));
      const densitySqm = Number((base.densitySqm * waveFactor).toFixed(2));
      const level = classifyDensity(occPct);
      const congestionIdx = Number(Math.min(100, occPct * 0.95).toFixed(1));

      insertPopObs.run(
        p.id,
        estPop,
        p.capacity,
        occPct,
        Math.round(base.inRate * waveFactor),
        Math.round(base.outRate * (0.9 + (1 - waveFactor) * 0.2)),
        'SIMULATED_HISTORICAL_SEED',
        0.85,
        1,
        ts,
      );

      insertDenObs.run(
        p.id,
        densitySqm,
        level,
        congestionIdx,
        'SIMULATED_HISTORICAL_SEED',
        0.84,
        1,
        ts,
      );
    }
  }

  // 6. Crowd Movement Corridors
  const insertFlow = db.prepare(`
    INSERT INTO crowd_flow_observations (
      corridor_id, corridor_name, from_zone_id, to_zone_id,
      flow_rate_per_min, velocity_mps, congestion_level, is_simulated, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const corridors = [
    ['COR-01', 'Panchavati → Ramkund Ghat Approach (Demo)', 'Z-02', 'Z-01', 640, 0.52, 'bottleneck'],
    ['COR-02', 'Tapovan → Panchavati Shahi Marg (Demo)', 'Z-03', 'Z-02', 490, 0.78, 'heavy'],
    ['COR-03', 'Sadhugram East → Tapovan North (Demo)', 'Z-04', 'Z-03', 310, 1.12, 'moderate'],
    ['COR-04', 'Nashik Road Rail → Sadhugram Shuttle Axis (Demo)', 'Z-05', 'Z-04', 420, 0.94, 'heavy'],
    ['COR-05', 'Gangapur Parking → Ramkund West Feeder (Demo)', 'Z-06', 'Z-01', 260, 1.24, 'free'],
    ['COR-06', 'Mahamarg Corridor → Kushavarta Kund (Demo)', 'Z-08', 'Z-07', 530, 0.58, 'bottleneck'],
  ];

  for (const c of corridors) {
    insertFlow.run(c[0], c[1], c[2], c[3], c[4], c[5], c[6], 1, now);
  }

  // 7. Demonstration Alerts
  const insertAlert = db.prepare(`
    INSERT OR IGNORE INTO alerts (
      id, title, description, category, severity, status, zone_id, location_name,
      latitude, longitude, responsible_department, assigned_to, acknowledged_by,
      acknowledged_at, resolved_by, resolved_at, resolution_notes, is_simulated, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const minsAgo = (m: number) => new Date(nowMs - m * 60000).toISOString();

  insertAlert.run(
    'ALT-1001',
    '[SIMULATED] Ramkund Ghat Critical Occupancy Threshold (>92%)',
    'Simulated telemetry indicates Ramkund Central Bathing Ghat approach has exceeded 90% holding capacity. Recommend temporary north-gate inflow throttling.',
    'critical_density',
    'critical',
    'active',
    'Z-01',
    'Ramkund Central Bathing Ghat (Demo)',
    20.0082,
    73.7912,
    'Nashik Mela Crowd Control & Riverfront Wing',
    null,
    null,
    null,
    null,
    null,
    null,
    1,
    minsAgo(14),
    minsAgo(14),
  );

  insertAlert.run(
    'ALT-1002',
    '[SIMULATED] Kushavarta Kund Queue Bottleneck',
    'Simulated queue density at Kushavarta Sacred Ghat reached 5.2 pax/m². Holding bays activated along Trimbak East Gate.',
    'critical_density',
    'critical',
    'acknowledged',
    'Z-07',
    'Kushavarta Kund Sacred Ghat (Demo)',
    19.9334,
    73.5326,
    'Trimbakeshwar Special Operations Command',
    'Inspector Rajesh Patil (Demo)',
    'iccc_commander',
    minsAgo(18),
    null,
    null,
    null,
    1,
    minsAgo(26),
    minsAgo(18),
  );

  insertAlert.run(
    'ALT-1003',
    '[SIMULATED] Heat Exhaustion Medical Triage Request',
    'Simulated medical camp report requesting two standby ambulances at Nashik Road Shuttle Bay for dehydrated pilgrims.',
    'medical_emergency',
    'high',
    'assigned',
    'Z-05',
    'Nashik Road Shuttle & Parking Yard (Demo)',
    19.9488,
    73.8405,
    'Emergency Medical & Fire Dispatch',
    'Dr. Sneha Joshi (Demo)',
    'ems_dispatch',
    minsAgo(31),
    null,
    null,
    null,
    1,
    minsAgo(40),
    minsAgo(28),
  );

  insertAlert.run(
    'ALT-1004',
    '[SIMULATED] Shuttle Feeder Lane Slowdown on Mahamarg',
    'Simulated traffic slowdown detected near Anjaneri Checkpoint Corridor. Average shuttle speed reduced to 14 km/h.',
    'traffic_congestion',
    'medium',
    'active',
    'Z-08',
    'Gate West-3 Trimbak Mahamarg Entry (Demo)',
    19.9675,
    73.6540,
    'Highway Patrol & Shuttle Operations',
    null,
    null,
    null,
    null,
    null,
    null,
    1,
    minsAgo(52),
    minsAgo(52),
  );

  insertAlert.run(
    'ALT-1005',
    '[SIMULATED] Hydration Kiosk Pressure Restored',
    'Simulated utility alert cleared: Tapovan Hydration Kiosk 4 water pressure normalized after valve reset.',
    'infrastructure_issue',
    'normal',
    'resolved',
    'Z-03',
    'Tapovan Hydration & Water Kiosk 4 (Demo)',
    20.0018,
    73.8195,
    'Tapovan Mela Administration',
    'Tapovan Utility Team',
    'zone_ramkund',
    minsAgo(110),
    'iccc_commander',
    minsAgo(75),
    'Simulated valve pressure verified at nominal level.',
    1,
    minsAgo(125),
    minsAgo(75),
  );

  // 8. Demonstration Emergency Incidents
  const insertIncident = db.prepare(`
    INSERT OR IGNORE INTO incidents (
      id, alert_id, title, description, type, severity, status, zone_id,
      location_name, latitude, longitude, responding_unit, assigned_officer,
      is_simulated, reported_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertIncident.run(
    'INC-501',
    'ALT-1001',
    '[SIMULATED] Ghat Approach Crowd Surge Mitigation',
    'Simulated rapid crowd marshalling response at Ahilyabai Holkar Bridge approach to divert pilgrims toward secondary ghats.',
    'critical_density',
    'critical',
    'dispatched',
    'Z-01',
    'Ramkund Central Bathing Ghat (Demo)',
    20.0082,
    73.7912,
    'Quick Response Crowd Unit R-02 (Demo)',
    'Inspector Rajesh Patil (Demo)',
    1,
    minsAgo(12),
    minsAgo(8),
  );

  insertIncident.run(
    'INC-502',
    'ALT-1003',
    '[SIMULATED] Transit Hub Medical Stabilization',
    'Simulated EMS Ambulance Team M-04 dispatched to Nashik Road Shuttle Yard for heat exhaustion triage.',
    'medical_emergency',
    'high',
    'on_site',
    'Z-05',
    'Nashik Road Shuttle & Parking Yard (Demo)',
    19.9488,
    73.8405,
    'EMS Mobile Unit M-04 (Demo)',
    'Dr. Sneha Joshi (Demo)',
    1,
    minsAgo(35),
    minsAgo(20),
  );

  insertIncident.run(
    'INC-503',
    null,
    '[SIMULATED] Lost Child Tracing Desk Case #29',
    'Simulated missing person coordination initiated between Kalaram Temple Precinct and Panchavati Sector Police HQ.',
    'missing_person',
    'medium',
    'open',
    'Z-02',
    'Kalaram Temple Precinct (Demo)',
    20.0074,
    73.8016,
    'Panchavati Missing Persons Cell (Demo)',
    'Sub-Insp. Kavita More (Demo)',
    1,
    minsAgo(48),
    minsAgo(45),
  );

  insertIncident.run(
    'INC-504',
    null,
    '[SIMULATED] Electrical Generator Minor Smoke Alert',
    'Simulated precautionary fire tender check at Sadhugram East temporary lighting substation. Contained with no casualties.',
    'fire_incident',
    'high',
    'contained',
    'Z-04',
    'Shahi Marg Fire & Rescue Station (Demo)',
    19.9978,
    73.8315,
    'Fire Rescue Tender F-01 (Demo)',
    'Station Officer V. Shinde (Demo)',
    1,
    minsAgo(95),
    minsAgo(60),
  );

  // 9. System Settings
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO system_settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)',
  );
  insertSetting.run('density_thresholds', JSON.stringify(DEFAULT_THRESHOLDS), 'system_seed', now);
  insertSetting.run(
    'simulation_config',
    JSON.stringify({
      demoMode: true,
      enabled: env.simulationEnabled,
      intervalMs: env.simulationIntervalMs,
      autoGenerateAlerts: true,
    }),
    'system_seed',
    now,
  );
  insertSetting.run(
    'data_connectors',
    JSON.stringify({
      cctvAnalytics: { label: 'CCTV Crowd Density Analytics API', status: 'standby_adapter', mode: 'simulated' },
      iotSensors: { label: 'Gate & Ghat IoT Turnstile Telemetry', status: 'standby_adapter', mode: 'simulated' },
      officialFeed: { label: 'Official Mela Command Feed', status: 'disconnected', mode: 'demo_fallback' },
    }),
    'system_seed',
    now,
  );

  // 10. Initial Audit Log
  db.prepare(
    'INSERT INTO audit_logs (actor_id, actor_username, actor_role, action, entity_type, entity_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    'SYSTEM',
    'system_bootstrap',
    'super_admin',
    'DEMO_DATABASE_SEEDED',
    'system',
    'bootstrap',
    JSON.stringify({ zones: zonesGeo.features.length, locations: locsGeo.features.length, demoMode: true }),
    now,
  );

  ensureExpansionSeeded();
}

export function ensureExpansionSeeded(): void {
  const db = getDb();
  const now = new Date().toISOString();

  // 1. Ensure 7 Domain-Scoped RBAC Roles exist (alongside legacy role aliases)
  const insertRole = db.prepare(
    'INSERT OR IGNORE INTO roles (id, name, description, permissions_json, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const domainRoles = [
    [
      'infrastructure_admin',
      'Infrastructure Admin',
      'Manage all 16 facility categories, CSV bulk import, OSM Overpass sync, and verification.',
      JSON.stringify(['dashboard:read', 'gis:read', 'facilities:write', 'locations:write', 'zones:write', 'analytics:export']),
    ],
    [
      'transport_admin',
      'Transport Admin',
      'Manage CITILINC bus stops, shuttle routes, parking facilities, and GTFS/GPS adapters.',
      JSON.stringify(['dashboard:read', 'gis:read', 'transport:write', 'facilities:write', 'movement:read']),
    ],
    [
      'medical_admin',
      'Medical Admin',
      'Manage hospitals, emergency medical centres, ambulance triage posts, and medical alerts.',
      JSON.stringify(['dashboard:read', 'gis:read', 'medical:write', 'facilities:write', 'alerts:write', 'incidents:write']),
    ],
    [
      'accommodation_admin',
      'Accommodation Admin',
      'Manage hotels, guesthouses, lodges, dharamshalas, and pilgrim dining verification.',
      JSON.stringify(['dashboard:read', 'gis:read', 'accommodation:write', 'facilities:write']),
    ],
    [
      'security_admin',
      'Security Admin',
      'Manage police stations, assistance booths, women desks, citizen reports, and security alerts.',
      JSON.stringify(['dashboard:read', 'gis:read', 'security:write', 'citizen_reports:write', 'alerts:write', 'incidents:write']),
    ],
  ];
  for (const r of domainRoles) {
    insertRole.run(r[0], r[1], r[2], r[3], now);
  }

  // Ensure domain role demo operators exist
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users
    (id, username, full_name, email, password_hash, role_id, department, assigned_zone_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const domainUsers = [
    ['USR-006', 'infra_admin', 'Vikram Sawant (Demo)', 'infra@simhastha2027.demo', hashPassword('Infra@2027'), 'infrastructure_admin', 'Mela Infrastructure Engineering Wing', null, 'active'],
    ['USR-007', 'transport_admin', 'Anjali Pawar (Demo)', 'transport@simhastha2027.demo', hashPassword('Transit@2027'), 'transport_admin', 'CITILINC & Mela Shuttle Ops', null, 'active'],
    ['USR-008', 'medical_admin', 'Dr. Nilesh Gokhale (Demo)', 'medical@simhastha2027.demo', hashPassword('Medical@2027'), 'medical_admin', 'Mela Medical & Trauma Directorate', null, 'active'],
    ['USR-009', 'accom_admin', 'Priya Deshpande (Demo)', 'accom@simhastha2027.demo', hashPassword('Accom@2027'), 'accommodation_admin', 'Pilgrim Hospitality & Dining Cell', null, 'active'],
    ['USR-010', 'security_admin', 'ACP Rohit Shinde (Demo)', 'security@simhastha2027.demo', hashPassword('Security@2027'), 'security_admin', 'Nashik-Trimbak Police Command', null, 'active'],
  ];
  for (const u of domainUsers) {
    insertUser.run(u[0], u[1], u[2], u[3], u[4], u[5], u[6], u[7], u[8], now);
  }

  // 2. Seed 16-Category Facilities + CITILINC Stops & Routes
  const facCount = (db.prepare('SELECT COUNT(*) as c FROM facilities').get() as { c: number }).c;
  if (facCount === 0) {
    const facPath = path.join(env.geoDataDir, 'facilities16.json');
    if (fs.existsSync(facPath)) {
      const parsed = JSON.parse(fs.readFileSync(facPath, 'utf8')) as {
        facilities: Array<any>;
        citilincRoutes: Array<any>;
      };
      const insFac = db.prepare(`
        INSERT OR IGNORE INTO facilities (
          id, name, category, zone_id, address, latitude, longitude, status,
          verification_status, provenance, contact, hours, meta_json, is_simulated, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      const insStop = db.prepare(`
        INSERT OR IGNORE INTO citilinc_stops (
          id, facility_id, stop_code, name, latitude, longitude, shelter, accessibility, status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const f of parsed.facilities) {
        insFac.run(
          f.id,
          f.name,
          f.category,
          f.zoneId || null,
          f.address,
          f.latitude,
          f.longitude,
          f.status || 'operational',
          f.verificationStatus || 'DEMONSTRATION_ONLY',
          f.provenance || 'SIMULATED_MELA_SEED',
          f.contact ?? null,
          f.hours ?? null,
          JSON.stringify(f.meta || {}),
          now,
        );
        if (f.category === 'citilinc_bus_stop') {
          insStop.run(
            `STOP-${f.id}`,
            f.id,
            `CT-${f.id.replace('FAC-', '')}`,
            f.name,
            f.latitude,
            f.longitude,
            f.meta?.shelter ? 1 : 0,
            f.meta?.accessibility || 'Standard',
            f.status || 'operational',
            now,
          );
        }
      }

      const insRoute = db.prepare(`
        INSERT OR IGNORE INTO citilinc_routes (id, code, name, corridor, frequency_note, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insRouteStop = db.prepare(`
        INSERT INTO citilinc_route_stops (route_id, stop_id, sequence_order) VALUES (?, ?, ?)
      `);

      for (const r of parsed.citilincRoutes || []) {
        insRoute.run(r.id, r.code, r.name, r.corridor, r.frequencyNote, r.status, now);
        (r.stopIds || []).forEach((fid: string, idx: number) => {
          const stopRow = db.prepare('SELECT id FROM citilinc_stops WHERE facility_id = ?').get(fid) as
            | { id: string }
            | undefined;
          if (stopRow) {
            insRouteStop.run(r.id, stopRow.id, idx + 1);
          }
        });
      }
    }
  }

  // 3. Seed Citizen Incident Reports
  const citCount = (db.prepare('SELECT COUNT(*) as c FROM citizen_incident_reports').get() as { c: number }).c;
  if (citCount === 0) {
    const insCit = db.prepare(`
      INSERT INTO citizen_incident_reports (
        id, title, category, description, zone_id, location_name, latitude, longitude,
        reporter_alias, status, assigned_unit, is_simulated, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    insCit.run(
      'CIT-301',
      '[SIMULATED] Crowd Barricade Gap Near Ramkund Bridge',
      'crowd_safety',
      'Volunteer steward reported pedestrian pinch-point at north barrier approach.',
      'Z-01',
      'Ramkund Central Bathing Ghat (Demo)',
      20.0082,
      73.7912,
      'Mela Volunteer #14 (Demo)',
      'triaged',
      'Ramkund Sector Booth (Demo)',
      now,
      now,
    );
    insCit.run(
      'CIT-302',
      '[SIMULATED] Drinking Water Tank Refill Request',
      'sanitation_water',
      'Pilgrim reported low water flow at eastern tap row.',
      'Z-03',
      'Tapovan Central Spine (Demo)',
      20.0018,
      73.8195,
      'Pilgrim Desk Report (Demo)',
      'submitted',
      null,
      now,
      now,
    );
  }

  // 4. Seed 6 Pluggable Provider Adapters
  const adpCount = (db.prepare('SELECT COUNT(*) as c FROM provider_adapters').get() as { c: number }).c;
  if (adpCount === 0) {
    const insAdp = db.prepare(
      'INSERT OR IGNORE INTO provider_adapters (id, name, domain, status, mode, last_sync_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const adapters = [
      ['osm_overpass', 'OpenStreetMap Overpass API', 'facilities', 'ready', 'live_api_capable', null],
      ['citilinc_gtfs', 'CITILINC GTFS / Live Bus GPS Feed', 'transport', 'standby', 'scheduled_fallback', null],
      ['nhm_108_ems', '108 EMS & Hospital Bed Availability Feed', 'medical', 'standby', 'manual_verification_only', null],
      ['mela_accom_reg', 'Official Dharamshala & Hotel Tariff Registry', 'accommodation', 'standby', 'verified_registry_pending', null],
      ['cctv_crowd_agg', 'Aggregate CCTV Density Analytics Engine', 'crowd', 'active', 'simulated_telemetry', now],
      ['cctns_112_cad', 'Police 112 / Women Helpline 1091 CAD Bridge', 'security', 'standby', 'citizen_queue_bridge', null],
    ];
    for (const a of adapters) {
      insAdp.run(a[0], a[1], a[2], a[3], a[4], a[5]);
    }
  }
}
