/**
 * Cloud SQL PostgreSQL (Drizzle-compatible) Schema Descriptor
 * Mirrors the 20 normalized operational tables defined in database/migrations/001_init_postgis.sql
 */

export const POSTGRES_TABLES = [
  'roles',
  'users',
  'zones',
  'locations',
  'facilities',
  'citilinc_stops',
  'citilinc_routes',
  'citilinc_route_stops',
  'medical_facilities_meta',
  'accommodation_meta',
  'restaurant_meta',
  'security_posts_meta',
  'citizen_incident_reports',
  'population_observations',
  'density_observations',
  'crowd_flow_observations',
  'alerts',
  'incidents',
  'documents_intelligence',
  'provider_adapters',
  'audit_logs',
  'system_settings',
] as const;

export const FACILITY_CATEGORIES_16 = [
  'citilinc_bus_stop',
  'hospital',
  'emergency_medical_centre',
  'guesthouse',
  'restaurant',
  'hotel',
  'lodge_dharamshala',
  'police_station',
  'police_assistance_booth',
  'fire_station',
  'parking',
  'public_toilet',
  'drinking_water',
  'lost_and_found',
  'tourist_info',
  'control_room',
] as const;

export const RBAC_ROLES_7 = [
  'super_admin',
  'infrastructure_admin',
  'transport_admin',
  'medical_admin',
  'accommodation_admin',
  'security_admin',
  'observer',
] as const;
