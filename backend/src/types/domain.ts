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

export interface ZoneRecord {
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
  boundaryGeojson: unknown;
  centroidLat: number;
  centroidLng: number;
  dataSource: string;
  confidence: number;
  isSimulated: boolean;
  updatedAt: string;
}

export interface LocationRecord {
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

export interface AlertRecord {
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

export interface IncidentRecord {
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

export interface SimulationConfig {
  demoMode: boolean;
  enabled: boolean;
  intervalMs: number;
  autoGenerateAlerts: boolean;
}
