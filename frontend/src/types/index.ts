export type RoleId =
  | 'super_admin'
  | 'command_admin'
  | 'zone_officer'
  | 'emergency_operator'
  | 'infrastructure_admin'
  | 'transport_admin'
  | 'medical_admin'
  | 'accommodation_admin'
  | 'security_admin'
  | 'observer';

export type FacilityCategory16 =
  | 'citilinc_bus_stop'
  | 'hospital'
  | 'emergency_medical_centre'
  | 'guesthouse'
  | 'restaurant'
  | 'hotel'
  | 'lodge_dharamshala'
  | 'police_station'
  | 'police_assistance_booth'
  | 'fire_station'
  | 'parking'
  | 'public_toilet'
  | 'drinking_water'
  | 'lost_and_found'
  | 'tourist_info'
  | 'control_room';

export type DensityLevel = 'low' | 'moderate' | 'high' | 'critical';

export type LocationCategory =
  | 'ghat'
  | 'temple'
  | 'hospital'
  | 'medical_camp'
  | 'police_station'
  | 'fire_station'
  | 'bus_stop'
  | 'guesthouse'
  | 'restaurant'
  | 'hotel'
  | 'parking'
  | 'toilet'
  | 'drinking_water'
  | 'gate'
  | 'control_room';

export type LocationStatus = 'operational' | 'limited' | 'congested' | 'closed';

export type AlertCategory =
  | 'critical_density'
  | 'traffic_congestion'
  | 'medical_emergency'
  | 'fire_incident'
  | 'missing_person'
  | 'blocked_route'
  | 'infrastructure_issue'
  | 'operational_warning';

export type AlertSeverity = 'critical' | 'high' | 'medium' | 'normal';
export type AlertStatus = 'active' | 'acknowledged' | 'assigned' | 'resolved';
export type IncidentStatus = 'open' | 'dispatched' | 'on_site' | 'contained' | 'closed';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  roleId: RoleId;
  roleName: string;
  permissions: string[];
  department: string;
  assignedZoneId: string | null;
  status: 'active' | 'suspended';
}

export interface Zone {
  id: string;
  code: string;
  name: string;
  sector: string;
  description: string;
  capacity: number;
  currentPopulation: number;
  occupancyPct: number;
  densityPerSqm: number;
  densityStatus: DensityLevel;
  incomingRatePerHr: number;
  outgoingRatePerHr: number;
  responsibleDepartment: string;
  boundaryGeojson?: unknown;
  centroidLat: number;
  centroidLng: number;
  dataSource: string;
  confidence: number;
  isSimulated: boolean;
  updatedAt: string;
  locationCount?: number;
}

export interface ImportantLocation {
  id: string;
  name: string;
  category: LocationCategory;
  zoneId: string | null;
  zoneName?: string | null;
  address: string;
  latitude: number;
  longitude: number;
  status: LocationStatus;
  contactInfo: string | null;
  capacity: number | null;
  verificationStatus: string;
  isSimulated: boolean;
  updatedAt: string;
}

export interface AlertItem {
  id: string;
  title: string;
  description: string;
  category: AlertCategory;
  severity: AlertSeverity;
  status: AlertStatus;
  zoneId: string | null;
  zoneName?: string | null;
  locationName: string;
  latitude: number | null;
  longitude: number | null;
  responsibleDepartment: string;
  assignedTo: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNotes: string | null;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentItem {
  id: string;
  alertId: string | null;
  title: string;
  description: string;
  type: AlertCategory;
  severity: AlertSeverity;
  status: IncidentStatus;
  zoneId: string | null;
  zoneName?: string | null;
  locationName: string;
  latitude: number;
  longitude: number;
  respondingUnit: string;
  assignedOfficer: string | null;
  isSimulated: boolean;
  reportedAt: string;
  updatedAt: string;
}

export interface DensityThresholds {
  lowMaxPct: number;
  moderateMaxPct: number;
  highMaxPct: number;
  criticalMinPct: number;
  warningSqmDensity: number;
  criticalSqmDensity: number;
}

export interface FacilityItem {
  id: string;
  name: string;
  category: FacilityCategory16;
  zoneId: string | null;
  zoneName?: string | null;
  address: string;
  latitude: number;
  longitude: number;
  status: string;
  verificationStatus: string;
  provenance: string;
  contact: string | null;
  hours: string | null;
  meta: Record<string, unknown>;
  isSimulated: boolean;
  verifiedAt?: string | null;
  updatedAt: string;
  distanceKm?: number;
}

export interface CitilincStop {
  id: string;
  facilityId: string | null;
  stopCode: string;
  name: string;
  latitude: number;
  longitude: number;
  shelter: boolean;
  accessibility: string;
  status: string;
  updatedAt: string;
}

export interface CitilincRoute {
  id: string;
  code: string;
  name: string;
  corridor: string;
  frequencyNote: string;
  status: string;
  updatedAt: string;
  stops: Array<{
    stopId: string;
    stopCode: string;
    name: string;
    latitude: number;
    longitude: number;
    sequenceOrder: number;
  }>;
}

export interface CitizenReport {
  id: string;
  title: string;
  category: string;
  description: string;
  zoneId: string | null;
  zoneName?: string | null;
  locationName: string;
  latitude: number | null;
  longitude: number | null;
  reporterAlias: string;
  status: 'submitted' | 'triaged' | 'dispatched' | 'resolved';
  assignedUnit: string | null;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentIntelItem {
  id: string;
  filename: string;
  fileType: string;
  byteSize: number;
  summary: string;
  extractedSections: Array<{ heading: string; excerpt: string }>;
  uploadedBy: string;
  createdAt: string;
}

export interface ProviderAdapter {
  id: string;
  name: string;
  domain: string;
  status: string;
  mode: string;
  lastSyncAt: string | null;
}

export interface GlobalSearchResult {
  id: string;
  entityType: 'facility' | 'zone' | 'citilinc_stop' | 'incident';
  title: string;
  subtitle: string;
  category: string;
  latitude: number;
  longitude: number;
  status: string;
  verificationStatus: string;
  distanceKm: number | null;
  href: string;
}

export interface PresentationSlidePayload {
  slideNumber: number;
  kicker: string;
  title: string;
  subtitle: string;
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
