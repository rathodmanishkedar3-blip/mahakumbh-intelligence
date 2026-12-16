import crypto from 'crypto';
import zonesGeo from '@/data/zones.json';
import locationsGeo from '@/data/locations.json';
import roadsGeo from '@/data/roads_bridges.json';
import facilitiesSeed from '@/data/facilities16.json';
import type {
  AlertItem,
  AuthUser,
  CitilincRoute,
  CitilincStop,
  CitizenReport,
  DensityLevel,
  DensityThresholds,
  DocumentIntelItem,
  FacilityCategory16,
  FacilityItem,
  ImportantLocation,
  IncidentItem,
  ProviderAdapter,
  RoleId,
  Zone,
} from '@/types';

const DEMO_SECRET = process.env.JWT_SECRET || 'mahakumbh-vercel-demo-secret-2027';

export interface RoleDef {
  id: RoleId;
  name: string;
  description: string;
  permissions: string[];
}

export interface StoredUser extends AuthUser {
  passwordPlainDemo: string;
  lastLoginAt: string | null;
}

const ROLES: RoleDef[] = [
  {
    id: 'super_admin',
    name: 'Super Administrator',
    description: 'Full platform governance, RBAC user administration, system configuration, and Mela command controls.',
    permissions: ['*'],
  },
  {
    id: 'command_admin',
    name: 'Command Center Administrator',
    description: 'Operational control over zones, infrastructure locations, alerts, incidents, thresholds, and analytics exports.',
    permissions: [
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
    ],
  },
  {
    id: 'zone_officer',
    name: 'Zone Officer',
    description: 'Manage sector infrastructure status, acknowledge zone alerts, and update field incident status.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'population:read',
      'density:read',
      'movement:read',
      'locations:write',
      'alerts:ack',
      'incidents:update',
    ],
  },
  {
    id: 'emergency_operator',
    name: 'Emergency Response Operator',
    description: 'Create, acknowledge, assign, dispatch, and resolve live operational alerts and field incidents.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'population:read',
      'density:read',
      'movement:read',
      'alerts:write',
      'incidents:write',
    ],
  },
  {
    id: 'infrastructure_admin',
    name: 'Infrastructure Administrator',
    description: 'Manage all 16 facility categories, CSV bulk import, verification status, and OSM Overpass sync.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'locations:write',
      'facilities:write',
      'facilities:verify',
      'analytics:read',
      'analytics:export',
      'audit:read',
    ],
  },
  {
    id: 'transport_admin',
    name: 'Transport Administrator',
    description: 'Manage CITILINC bus stops, shuttle corridors, parking bays, and transit adapter status.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'transport:write',
      'facilities:write',
      'analytics:read',
    ],
  },
  {
    id: 'medical_admin',
    name: 'Medical Administrator',
    description: 'Oversee hospitals, emergency medical camps, trauma dispatch readiness, and 108/112 directories.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'medical:write',
      'facilities:write',
      'alerts:ack',
      'incidents:update',
    ],
  },
  {
    id: 'accommodation_admin',
    name: 'Accommodation & Dining Administrator',
    description: 'Verify hotels, guesthouses, lodges, dharamshalas, and pilgrim dining/bhojanalaya directories.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'accommodation:write',
      'facilities:write',
    ],
  },
  {
    id: 'security_admin',
    name: 'Security Administrator',
    description: 'Command police stations, assistance booths, fire stations, control rooms, and citizen incident triage.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'security:write',
      'facilities:write',
      'alerts:write',
      'incidents:write',
      'citizen_reports:triage',
      'audit:read',
    ],
  },
  {
    id: 'observer',
    name: 'Read-only Observer',
    description: 'Situational awareness read-only access across GIS command map, crowd metrics, and analytical views.',
    permissions: [
      'dashboard:read',
      'gis:read',
      'population:read',
      'density:read',
      'movement:read',
      'analytics:read',
    ],
  },
];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function classifyDensity(occupancyPct: number, t: DensityThresholds): DensityLevel {
  if (occupancyPct >= t.criticalMinPct) return 'critical';
  if (occupancyPct >= t.moderateMaxPct) return 'high';
  if (occupancyPct >= t.lowMaxPct) return 'moderate';
  return 'low';
}

function centroid(coords: number[][]): { lat: number; lng: number } {
  const ring = coords.slice(0, -1);
  if (ring.length === 0) return { lat: 20.006, lng: 73.792 };
  const s = ring.reduce((acc, p) => ({ lng: acc.lng + p[0], lat: acc.lat + p[1] }), { lng: 0, lat: 0 });
  return { lat: Number((s.lat / ring.length).toFixed(6)), lng: Number((s.lng / ring.length).toFixed(6)) };
}

class ServerlessDemoStore {
  public roles = ROLES;
  public users: StoredUser[];
  public zones: Zone[];
  public locations: ImportantLocation[];
  public alerts: AlertItem[];
  public incidents: IncidentItem[];
  public facilities: FacilityItem[];
  public citilincStops: CitilincStop[];
  public citilincRoutes: CitilincRoute[];
  public citizenReports: CitizenReport[];
  public documents: DocumentIntelItem[];
  public providerAdapters: ProviderAdapter[];
  public corridors: Array<{
    id: number;
    corridorId: string;
    corridorName: string;
    fromZoneId: string;
    fromZoneName: string;
    toZoneId: string;
    toZoneName: string;
    flowRatePerMin: number;
    velocityMps: number;
    congestionLevel: string;
    observedAt: string;
  }>;
  public thresholds: DensityThresholds = {
    lowMaxPct: 50,
    moderateMaxPct: 75,
    highMaxPct: 90,
    criticalMinPct: 90,
    warningSqmDensity: 3.5,
    criticalSqmDensity: 5.0,
  };
  public simulationConfig = {
    demoMode: true,
    enabled: true,
    intervalMs: 5000,
    autoGenerateAlerts: true,
  };
  public auditLogs: Array<{
    id: number;
    actorId: string;
    actorUsername: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string | null;
    details: Record<string, unknown>;
    createdAt: string;
  }>;
  public populationHistory: Array<{
    timestamp: string;
    totalPopulation: number;
    totalIncoming: number;
    totalOutgoing: number;
    avgOccupancyPct: number;
  }>;
  private lastTickAt = Date.now();

  constructor() {
    const now = new Date().toISOString();
    const nowMs = Date.now();
    const minsAgo = (m: number) => new Date(nowMs - m * 60000).toISOString();

    this.users = [
      {
        id: 'USR-001',
        username: 'superadmin',
        fullName: 'Dr. Arvind Deshmukh (Demo)',
        email: 'superadmin@simhastha2027.demo',
        roleId: 'super_admin',
        roleName: 'Super Administrator',
        permissions: ['*'],
        department: 'Mela Authority Apex Directorate',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'KumbhAdmin@2027',
        lastLoginAt: now,
      },
      {
        id: 'USR-002',
        username: 'iccc_commander',
        fullName: 'Meera Kulkarni (Demo)',
        email: 'commander@simhastha2027.demo',
        roleId: 'command_admin',
        roleName: 'Command Center Administrator',
        permissions: ROLES[1].permissions,
        department: 'Integrated Command & Control Centre',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Command@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-003',
        username: 'zone_ramkund',
        fullName: 'Inspector Rajesh Patil (Demo)',
        email: 'ramkund.officer@simhastha2027.demo',
        roleId: 'zone_officer',
        roleName: 'Zone Officer',
        permissions: ROLES[2].permissions,
        department: 'Nashik Riverfront Sector Ops',
        assignedZoneId: 'Z-01',
        status: 'active',
        passwordPlainDemo: 'ZoneOps@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-004',
        username: 'ems_dispatch',
        fullName: 'Dr. Sneha Joshi (Demo)',
        email: 'emergency@simhastha2027.demo',
        roleId: 'emergency_operator',
        roleName: 'Emergency Response Operator',
        permissions: ROLES[3].permissions,
        department: 'Emergency Medical & Fire Dispatch',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Rescue@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-005',
        username: 'observer_desk',
        fullName: 'State Monitoring Desk (Demo)',
        email: 'observer@simhastha2027.demo',
        roleId: 'observer',
        roleName: 'Read-only Observer',
        permissions: ROLES.find((r) => r.id === 'observer')!.permissions,
        department: 'State Disaster Management Cell',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Observe@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-006',
        username: 'infra_admin',
        fullName: 'Ananya Shinde (Demo)',
        email: 'infra@simhastha2027.demo',
        roleId: 'infrastructure_admin',
        roleName: 'Infrastructure Administrator',
        permissions: ROLES.find((r) => r.id === 'infrastructure_admin')!.permissions,
        department: 'Mela Municipal Engineering Cell',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Infra@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-007',
        username: 'transport_admin',
        fullName: 'Vikram Pawar (Demo)',
        email: 'citilinc@simhastha2027.demo',
        roleId: 'transport_admin',
        roleName: 'Transport Administrator',
        permissions: ROLES.find((r) => r.id === 'transport_admin')!.permissions,
        department: 'CITILINC & Mela Shuttle Authority',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Transit@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-008',
        username: 'medical_admin',
        fullName: 'Dr. Kavita Kulkarni (Demo)',
        email: 'medical@simhastha2027.demo',
        roleId: 'medical_admin',
        roleName: 'Medical Administrator',
        permissions: ROLES.find((r) => r.id === 'medical_admin')!.permissions,
        department: '108 / District Trauma Health Desk',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Medical@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-009',
        username: 'accom_admin',
        fullName: 'Prakash More (Demo)',
        email: 'stay@simhastha2027.demo',
        roleId: 'accommodation_admin',
        roleName: 'Accommodation & Dining Administrator',
        permissions: ROLES.find((r) => r.id === 'accommodation_admin')!.permissions,
        department: 'Pilgrim Hospitality & Bhojanalaya Audit',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Stay@2027',
        lastLoginAt: null,
      },
      {
        id: 'USR-010',
        username: 'security_admin',
        fullName: 'DCP Rohan Jadhav (Demo)',
        email: 'security@simhastha2027.demo',
        roleId: 'security_admin',
        roleName: 'Security Administrator',
        permissions: ROLES.find((r) => r.id === 'security_admin')!.permissions,
        department: 'Nashik Police & Mela 112 Command',
        assignedZoneId: null,
        status: 'active',
        passwordPlainDemo: 'Security@2027',
        lastLoginAt: null,
      },
    ];

    const baseline: Record<string, { pop: number; inRate: number; outRate: number; sqm: number }> = {
      'Z-01': { pop: 261000, inRate: 24500, outRate: 18200, sqm: 5.4 },
      'Z-02': { pop: 174000, inRate: 14200, outRate: 12900, sqm: 4.1 },
      'Z-03': { pop: 215000, inRate: 16800, outRate: 15100, sqm: 2.7 },
      'Z-04': { pop: 138000, inRate: 9400, outRate: 8800, sqm: 1.8 },
      'Z-05': { pop: 149000, inRate: 19200, outRate: 16500, sqm: 3.9 },
      'Z-06': { pop: 79000, inRate: 6200, outRate: 5400, sqm: 1.5 },
      'Z-07': { pop: 147500, inRate: 11800, outRate: 9400, sqm: 5.2 },
      'Z-08': { pop: 84000, inRate: 10500, outRate: 9900, sqm: 2.3 },
    };

    this.zones = (zonesGeo.features as any[]).map((f) => {
      const p = f.properties;
      const b = baseline[p.id] || { pop: Math.round(p.capacity * 0.5), inRate: 8000, outRate: 7500, sqm: 2.2 };
      const occPct = Number(((b.pop / p.capacity) * 100).toFixed(1));
      const c = centroid(f.geometry.coordinates[0]);
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        sector: p.sector,
        description: p.description,
        capacity: p.capacity,
        currentPopulation: b.pop,
        occupancyPct: occPct,
        densityPerSqm: b.sqm,
        densityStatus: classifyDensity(occPct, this.thresholds),
        incomingRatePerHr: b.inRate,
        outgoingRatePerHr: b.outRate,
        responsibleDepartment: p.responsibleDepartment,
        boundaryGeojson: f.geometry,
        centroidLat: c.lat,
        centroidLng: c.lng,
        dataSource: 'SIMULATED_TELEMETRY',
        confidence: 0.86,
        isSimulated: true,
        updatedAt: now,
      };
    });

    const zoneNameMap = new Map(this.zones.map((z) => [z.id, z.name]));

    this.locations = (locationsGeo.features as any[]).map((f) => {
      const p = f.properties;
      const [lng, lat] = f.geometry.coordinates;
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        zoneId: p.zoneId,
        zoneName: zoneNameMap.get(p.zoneId) || null,
        address: p.address,
        latitude: lat,
        longitude: lng,
        status: p.status,
        contactInfo: p.contactInfo,
        capacity: p.capacity,
        verificationStatus: p.verificationStatus || 'DEMONSTRATION_ONLY',
        isSimulated: true,
        updatedAt: now,
      };
    });

    this.corridors = [
      { id: 1, corridorId: 'COR-01', corridorName: 'Panchavati → Ramkund Ghat Approach (Demo)', fromZoneId: 'Z-02', fromZoneName: zoneNameMap.get('Z-02') || '', toZoneId: 'Z-01', toZoneName: zoneNameMap.get('Z-01') || '', flowRatePerMin: 640, velocityMps: 0.52, congestionLevel: 'bottleneck', observedAt: now },
      { id: 2, corridorId: 'COR-02', corridorName: 'Tapovan → Panchavati Shahi Marg (Demo)', fromZoneId: 'Z-03', fromZoneName: zoneNameMap.get('Z-03') || '', toZoneId: 'Z-02', toZoneName: zoneNameMap.get('Z-02') || '', flowRatePerMin: 490, velocityMps: 0.78, congestionLevel: 'heavy', observedAt: now },
      { id: 3, corridorId: 'COR-03', corridorName: 'Sadhugram East → Tapovan North (Demo)', fromZoneId: 'Z-04', fromZoneName: zoneNameMap.get('Z-04') || '', toZoneId: 'Z-03', toZoneName: zoneNameMap.get('Z-03') || '', flowRatePerMin: 310, velocityMps: 1.12, congestionLevel: 'moderate', observedAt: now },
      { id: 4, corridorId: 'COR-04', corridorName: 'Nashik Road Rail → Sadhugram Shuttle Axis (Demo)', fromZoneId: 'Z-05', fromZoneName: zoneNameMap.get('Z-05') || '', toZoneId: 'Z-04', toZoneName: zoneNameMap.get('Z-04') || '', flowRatePerMin: 420, velocityMps: 0.94, congestionLevel: 'heavy', observedAt: now },
      { id: 5, corridorId: 'COR-05', corridorName: 'Gangapur Parking → Ramkund West Feeder (Demo)', fromZoneId: 'Z-06', fromZoneName: zoneNameMap.get('Z-06') || '', toZoneId: 'Z-01', toZoneName: zoneNameMap.get('Z-01') || '', flowRatePerMin: 260, velocityMps: 1.24, congestionLevel: 'free', observedAt: now },
      { id: 6, corridorId: 'COR-06', corridorName: 'Mahamarg Corridor → Kushavarta Kund (Demo)', fromZoneId: 'Z-08', fromZoneName: zoneNameMap.get('Z-08') || '', toZoneId: 'Z-07', toZoneName: zoneNameMap.get('Z-07') || '', flowRatePerMin: 530, velocityMps: 0.58, congestionLevel: 'bottleneck', observedAt: now },
    ];

    this.alerts = [
      {
        id: 'ALT-1001',
        title: '[SIMULATED] Ramkund Ghat Critical Occupancy Threshold (>92%)',
        description: 'Simulated telemetry indicates Ramkund Central Bathing Ghat approach has exceeded 90% holding capacity.',
        category: 'critical_density',
        severity: 'critical',
        status: 'active',
        zoneId: 'Z-01',
        zoneName: zoneNameMap.get('Z-01') || null,
        locationName: 'Ramkund Central Bathing Ghat (Demo)',
        latitude: 20.0082,
        longitude: 73.7912,
        responsibleDepartment: 'Nashik Mela Crowd Control & Riverfront Wing',
        assignedTo: null,
        acknowledgedBy: null,
        acknowledgedAt: null,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        isSimulated: true,
        createdAt: minsAgo(14),
        updatedAt: minsAgo(14),
      },
      {
        id: 'ALT-1002',
        title: '[SIMULATED] Kushavarta Kund Queue Bottleneck',
        description: 'Simulated queue density at Kushavarta Sacred Ghat reached 5.2 pax/m². Holding bays activated.',
        category: 'critical_density',
        severity: 'critical',
        status: 'acknowledged',
        zoneId: 'Z-07',
        zoneName: zoneNameMap.get('Z-07') || null,
        locationName: 'Kushavarta Kund Sacred Ghat (Demo)',
        latitude: 19.9334,
        longitude: 73.5326,
        responsibleDepartment: 'Trimbakeshwar Special Operations Command',
        assignedTo: 'Inspector Rajesh Patil (Demo)',
        acknowledgedBy: 'iccc_commander',
        acknowledgedAt: minsAgo(18),
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        isSimulated: true,
        createdAt: minsAgo(26),
        updatedAt: minsAgo(18),
      },
      {
        id: 'ALT-1003',
        title: '[SIMULATED] Heat Exhaustion Medical Triage Request',
        description: 'Simulated medical camp report requesting two standby ambulances at Nashik Road Shuttle Bay.',
        category: 'medical_emergency',
        severity: 'high',
        status: 'assigned',
        zoneId: 'Z-05',
        zoneName: zoneNameMap.get('Z-05') || null,
        locationName: 'Nashik Road Shuttle & Parking Yard (Demo)',
        latitude: 19.9488,
        longitude: 73.8405,
        responsibleDepartment: 'Emergency Medical & Fire Dispatch',
        assignedTo: 'Dr. Sneha Joshi (Demo)',
        acknowledgedBy: 'ems_dispatch',
        acknowledgedAt: minsAgo(31),
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        isSimulated: true,
        createdAt: minsAgo(40),
        updatedAt: minsAgo(28),
      },
      {
        id: 'ALT-1004',
        title: '[SIMULATED] Shuttle Feeder Lane Slowdown on Mahamarg',
        description: 'Simulated traffic slowdown detected near Anjaneri Checkpoint Corridor.',
        category: 'traffic_congestion',
        severity: 'medium',
        status: 'active',
        zoneId: 'Z-08',
        zoneName: zoneNameMap.get('Z-08') || null,
        locationName: 'Gate West-3 Trimbak Mahamarg Entry (Demo)',
        latitude: 19.9675,
        longitude: 73.654,
        responsibleDepartment: 'Highway Patrol & Shuttle Operations',
        assignedTo: null,
        acknowledgedBy: null,
        acknowledgedAt: null,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        isSimulated: true,
        createdAt: minsAgo(52),
        updatedAt: minsAgo(52),
      },
    ];

    this.incidents = [
      {
        id: 'INC-501',
        alertId: 'ALT-1001',
        title: '[SIMULATED] Ghat Approach Crowd Surge Mitigation',
        description: 'Simulated rapid crowd marshalling response at Ahilyabai Holkar Bridge approach.',
        type: 'critical_density',
        severity: 'critical',
        status: 'dispatched',
        zoneId: 'Z-01',
        zoneName: zoneNameMap.get('Z-01') || null,
        locationName: 'Ramkund Central Bathing Ghat (Demo)',
        latitude: 20.0082,
        longitude: 73.7912,
        respondingUnit: 'Quick Response Crowd Unit R-02 (Demo)',
        assignedOfficer: 'Inspector Rajesh Patil (Demo)',
        isSimulated: true,
        reportedAt: minsAgo(12),
        updatedAt: minsAgo(8),
      },
      {
        id: 'INC-502',
        alertId: 'ALT-1003',
        title: '[SIMULATED] Transit Hub Medical Stabilization',
        description: 'Simulated EMS Ambulance Team M-04 dispatched to Nashik Road Shuttle Yard.',
        type: 'medical_emergency',
        severity: 'high',
        status: 'on_site',
        zoneId: 'Z-05',
        zoneName: zoneNameMap.get('Z-05') || null,
        locationName: 'Nashik Road Shuttle & Parking Yard (Demo)',
        latitude: 19.9488,
        longitude: 73.8405,
        respondingUnit: 'EMS Mobile Unit M-04 (Demo)',
        assignedOfficer: 'Dr. Sneha Joshi (Demo)',
        isSimulated: true,
        reportedAt: minsAgo(35),
        updatedAt: minsAgo(20),
      },
      {
        id: 'INC-503',
        alertId: null,
        title: '[SIMULATED] Lost Child Tracing Desk Case #29',
        description: 'Simulated missing person coordination initiated between Kalaram Temple and Panchavati Police HQ.',
        type: 'missing_person',
        severity: 'medium',
        status: 'open',
        zoneId: 'Z-02',
        zoneName: zoneNameMap.get('Z-02') || null,
        locationName: 'Kalaram Temple Precinct (Demo)',
        latitude: 20.0074,
        longitude: 73.8016,
        respondingUnit: 'Panchavati Missing Persons Cell (Demo)',
        assignedOfficer: 'Sub-Insp. Kavita More (Demo)',
        isSimulated: true,
        reportedAt: minsAgo(48),
        updatedAt: minsAgo(45),
      },
    ];

    this.auditLogs = [
      {
        id: 1,
        actorId: 'SYSTEM',
        actorUsername: 'system_bootstrap',
        actorRole: 'super_admin',
        action: 'DEMO_PLATFORM_INITIALIZED',
        entityType: 'system',
        entityId: 'bootstrap',
        details: { demoMode: true },
        createdAt: now,
      },
    ];

    this.populationHistory = [];
    const totalPop = this.zones.reduce((s, z) => s + z.currentPopulation, 0);
    const totalIn = this.zones.reduce((s, z) => s + z.incomingRatePerHr, 0);
    const totalOut = this.zones.reduce((s, z) => s + z.outgoingRatePerHr, 0);
    for (let h = 11; h >= 0; h--) {
      const wave = 0.78 + 0.22 * Math.sin(((11 - h) / 11) * Math.PI * 0.85);
      this.populationHistory.push({
        timestamp: new Date(nowMs - h * 3600 * 1000).toISOString(),
        totalPopulation: Math.round(totalPop * wave),
        totalIncoming: Math.round(totalIn * wave),
        totalOutgoing: Math.round(totalOut * (0.9 + (1 - wave) * 0.2)),
        avgOccupancyPct: Number((66 * wave).toFixed(1)),
      });
    }

    // reuse zoneNameMap from above
    this.facilities = (facilitiesSeed.facilities as Array<Record<string, unknown>>).map((f) => ({
      id: String(f.id),
      name: String(f.name),
      category: String(f.category) as FacilityCategory16,
      zoneId: f.zoneId ? String(f.zoneId) : null,
      zoneName: f.zoneId ? zoneNameMap.get(String(f.zoneId)) || null : null,
      address: String(f.address),
      latitude: Number(f.latitude),
      longitude: Number(f.longitude),
      status: String(f.status || 'operational'),
      verificationStatus: String(f.verificationStatus || 'DEMONSTRATION_ONLY'),
      provenance: String(f.provenance || 'SIMULATED_MELA_SEED'),
      contact: f.contact ? String(f.contact) : null,
      hours: f.hours ? String(f.hours) : null,
      meta: (f.meta as Record<string, unknown>) || {},
      isSimulated: true,
      verifiedAt: null,
      updatedAt: now,
    }));

    const stopFacilities = this.facilities.filter((f) => f.category === 'citilinc_bus_stop');
    this.citilincStops = stopFacilities.map((f, idx) => ({
      id: f.id,
      facilityId: f.id,
      stopCode: `NMP-${101 + idx}`,
      name: f.name,
      latitude: f.latitude,
      longitude: f.longitude,
      shelter: Boolean(f.meta?.shelter ?? true),
      accessibility: String(f.meta?.accessibility || 'Standard bay'),
      status: f.status,
      updatedAt: now,
    }));

    this.citilincRoutes = (facilitiesSeed.citilincRoutes as Array<Record<string, unknown>>).map((r) => {
      const sIds = Array.isArray(r.stopIds) ? r.stopIds.map(String) : [];
      return {
        id: String(r.id),
        code: String(r.code),
        name: String(r.name),
        corridor: String(r.corridor),
        frequencyNote: String(r.frequencyNote),
        status: String(r.status || 'active'),
        updatedAt: now,
        stops: sIds
          .map((sid, seqIdx) => {
            const st = this.citilincStops.find((x) => x.id === sid);
            if (!st) return null;
            return {
              stopId: st.id,
              stopCode: st.stopCode,
              name: st.name,
              latitude: st.latitude,
              longitude: st.longitude,
              sequenceOrder: seqIdx + 1,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x)),
      };
    });

    this.citizenReports = [
      {
        id: 'CIT-301',
        title: 'Pilgrim Drinking Water Tank Low Near Ghat Gate 3 (Demo)',
        category: 'infrastructure',
        description: 'Volunteer desk reports water pressure drop near North Holding Gate 3.',
        zoneId: 'Z-01',
        zoneName: zoneNameMap.get('Z-01') || null,
        locationName: 'Ramkund North Gate 3 (Demo)',
        latitude: 20.0091,
        longitude: 73.7924,
        reporterAlias: 'Seva Volunteer Unit-04',
        status: 'submitted',
        assignedUnit: null,
        isSimulated: true,
        createdAt: minsAgo(24),
        updatedAt: minsAgo(24),
      },
      {
        id: 'CIT-302',
        title: 'Pedestrian Bottleneck Around Nimani Bus Bay (Demo)',
        category: 'crowd_surge',
        description: 'Incoming pilgrim batch queuing outside main CITILINC shelter entrance.',
        zoneId: 'Z-02',
        zoneName: zoneNameMap.get('Z-02') || null,
        locationName: 'Panchavati Nimani Stand (Demo)',
        latitude: 20.0094,
        longitude: 73.8002,
        reporterAlias: 'Civic Warden #12',
        status: 'triaged',
        assignedUnit: 'Traffic Patrol Delta',
        isSimulated: true,
        createdAt: minsAgo(48),
        updatedAt: minsAgo(15),
      },
    ];

    this.documents = [
      {
        id: 'DOC-SEED-01',
        filename: 'Simhastha-2027-SOP-Sample.txt',
        fileType: 'txt',
        byteSize: 412,
        summary: 'Sample operational directive documenting aggregate-only crowd counting, 108/112 medical dispatch escalation, and zero fabrication of unverified commercial tariffs.',
        extractedSections: [
          { heading: 'Section 1', excerpt: 'All crowd analytics strictly use aggregate corridor and zone estimates with zero facial recognition.' },
          { heading: 'Section 2', excerpt: 'Emergency ambulance calls route through National 108 / 112 Command Desks across Ramkund and Trimbakeshwar.' },
        ],
        uploadedBy: 'superadmin',
        createdAt: minsAgo(90),
      },
    ];

    this.providerAdapters = [
      { id: 'ADP-01', name: 'CITILINC GTFS / Live AVL Adapter', domain: 'Transport', status: 'standby_adapter', mode: 'official_feed_pending', lastSyncAt: null },
      { id: 'ADP-02', name: 'Maharashtra 108 / HMIS Trauma Feed', domain: 'Medical', status: 'standby_adapter', mode: 'official_feed_pending', lastSyncAt: null },
      { id: 'ADP-03', name: 'Verified Pilgrim Dharamshala Registry', domain: 'Accommodation', status: 'standby_adapter', mode: 'manual_verification_only', lastSyncAt: null },
      { id: 'ADP-04', name: 'Nashik Police 112 / CCTNS Bridge', domain: 'Security', status: 'standby_adapter', mode: 'official_feed_pending', lastSyncAt: null },
      { id: 'ADP-05', name: 'OpenStreetMap Overpass Geospatial Sync', domain: 'GIS', status: 'ready', mode: 'live_public_overpass_api', lastSyncAt: minsAgo(60) },
      { id: 'ADP-06', name: 'Edge Turnstile & Crowd Density Bus', domain: 'Telemetry', status: 'simulated_active', mode: 'demo_websocket_stream', lastSyncAt: now },
    ];
  }

  public maybeTickSimulation(): void {
    if (!this.simulationConfig.enabled) return;
    if (Date.now() - this.lastTickAt < this.simulationConfig.intervalMs) return;
    this.runTick();
  }

  public runTick(): { zonesUpdated: number; totalPopulation: number } {
    this.lastTickAt = Date.now();
    const now = new Date().toISOString();
    let totalPop = 0;

    for (const z of this.zones) {
      const swing = (Math.random() - 0.48) * 0.022;
      const minP = Math.round(z.capacity * 0.25);
      const maxP = Math.round(z.capacity * 0.985);
      z.currentPopulation = Math.max(minP, Math.min(maxP, Math.round(z.currentPopulation * (1 + swing))));
      z.occupancyPct = Number(((z.currentPopulation / z.capacity) * 100).toFixed(1));
      z.densityStatus = classifyDensity(z.occupancyPct, this.thresholds);
      z.densityPerSqm = Number(Math.max(0.8, Math.min(6.4, (z.occupancyPct / 100) * 5.8)).toFixed(2));
      z.incomingRatePerHr = Math.max(2000, Math.round(z.incomingRatePerHr * (0.95 + Math.random() * 0.1)));
      z.outgoingRatePerHr = Math.max(2000, Math.round(z.outgoingRatePerHr * (0.95 + Math.random() * 0.1)));
      z.updatedAt = now;
      totalPop += z.currentPopulation;
    }

    for (const c of this.corridors) {
      c.flowRatePerMin = Math.max(120, Math.min(820, Math.round(c.flowRatePerMin * (0.95 + Math.random() * 0.1))));
      c.velocityMps = Number(Math.max(0.35, Math.min(1.45, 1.45 - (c.flowRatePerMin / 850) * 1.0)).toFixed(2));
      c.congestionLevel =
        c.flowRatePerMin > 560 ? 'bottleneck' : c.flowRatePerMin > 420 ? 'heavy' : c.flowRatePerMin > 280 ? 'moderate' : 'free';
      c.observedAt = now;
    }

    return { zonesUpdated: this.zones.length, totalPopulation: totalPop };
  }

  public reclassifyAllZones(): void {
    const now = new Date().toISOString();
    for (const z of this.zones) {
      z.densityStatus = classifyDensity(z.occupancyPct, this.thresholds);
      z.updatedAt = now;
    }
  }

  public addAudit(actor: AuthUser, action: string, entityType: string, entityId: string | null, details: Record<string, unknown> = {}) {
    this.auditLogs.unshift({
      id: this.auditLogs.length + 1,
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.roleId,
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 100) this.auditLogs.length = 100;
  }

  public signUserToken(user: StoredUser): string {
    const payload = Buffer.from(
      JSON.stringify({ sub: user.id, username: user.username, roleId: user.roleId, exp: Math.floor(Date.now() / 1000) + 43200 }),
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', DEMO_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  public verifyUserToken(authHeader: string | null): StoredUser | null {
    if (!authHeader?.startsWith('Bearer ')) return this.users[0];
    const token = authHeader.slice(7).trim();
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', DEMO_SECRET).update(payload).digest('base64url');
    if (sig !== expected) return null;
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub: string };
      return this.users.find((u) => u.id === decoded.sub && u.status === 'active') || null;
    } catch {
      return null;
    }
  }

  public getRoadsGeojson() {
    return roadsGeo;
  }
}

const g = globalThis as unknown as { __mahakumbhStore?: ServerlessDemoStore };
export const demoStore = g.__mahakumbhStore || (g.__mahakumbhStore = new ServerlessDemoStore());
