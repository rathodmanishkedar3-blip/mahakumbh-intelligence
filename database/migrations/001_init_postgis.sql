-- MAHAKUMBH INTELLIGENCE / Kumbh 360 — 20-Table Cloud SQL PostgreSQL + PostGIS Schema
-- Additive expansion preserving all original tables.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  firebase_uid TEXT,
  role_id TEXT NOT NULL REFERENCES roles(id),
  department TEXT NOT NULL,
  assigned_zone_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sector TEXT NOT NULL,
  description TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  current_population INTEGER NOT NULL DEFAULT 0,
  density_status TEXT NOT NULL DEFAULT 'low' CHECK (density_status IN ('low', 'moderate', 'high', 'critical')),
  responsible_department TEXT NOT NULL,
  boundary_geojson JSONB NOT NULL,
  boundary_geom GEOMETRY(Polygon, 4326),
  centroid_lat DOUBLE PRECISION NOT NULL,
  centroid_lng DOUBLE PRECISION NOT NULL,
  data_source TEXT NOT NULL DEFAULT 'SIMULATED_TELEMETRY',
  confidence NUMERIC(4,2) NOT NULL DEFAULT 0.85,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326),
  status TEXT NOT NULL DEFAULT 'operational',
  contact_info TEXT,
  capacity INTEGER,
  verification_status TEXT NOT NULL DEFAULT 'DEMONSTRATION_ONLY',
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS facilities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'citilinc_bus_stop', 'hospital', 'emergency_medical_centre', 'guesthouse',
    'restaurant', 'hotel', 'lodge_dharamshala', 'police_station',
    'police_assistance_booth', 'fire_station', 'parking', 'public_toilet',
    'drinking_water', 'lost_and_found', 'tourist_info', 'control_room'
  )),
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326),
  status TEXT NOT NULL DEFAULT 'operational',
  verification_status TEXT NOT NULL DEFAULT 'DEMONSTRATION_ONLY',
  provenance TEXT NOT NULL DEFAULT 'SIMULATED_MELA_SEED',
  contact TEXT,
  hours TEXT,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS citilinc_stops (
  id TEXT PRIMARY KEY,
  facility_id TEXT REFERENCES facilities(id) ON DELETE CASCADE,
  stop_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  shelter BOOLEAN NOT NULL DEFAULT FALSE,
  accessibility TEXT,
  status TEXT NOT NULL DEFAULT 'operational',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS citilinc_routes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  corridor TEXT NOT NULL,
  frequency_note TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS citilinc_route_stops (
  id BIGSERIAL PRIMARY KEY,
  route_id TEXT NOT NULL REFERENCES citilinc_routes(id) ON DELETE CASCADE,
  stop_id TEXT NOT NULL REFERENCES citilinc_stops(id) ON DELETE CASCADE,
  sequence_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS medical_facilities_meta (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  medical_type TEXT NOT NULL,
  emergency_ready BOOLEAN NOT NULL DEFAULT TRUE,
  ambulance_staged BOOLEAN NOT NULL DEFAULT FALSE,
  verified_beds INTEGER
);

CREATE TABLE IF NOT EXISTS accommodation_meta (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  price_tier TEXT NOT NULL,
  tariff_verified BOOLEAN NOT NULL DEFAULT FALSE,
  official_booking_url TEXT
);

CREATE TABLE IF NOT EXISTS restaurant_meta (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  dietary TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  price_band TEXT NOT NULL,
  near_ghat BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS security_posts_meta (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  security_unit TEXT NOT NULL,
  women_desk BOOLEAN NOT NULL DEFAULT FALSE,
  temporary_post BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS citizen_incident_reports (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  reporter_alias TEXT NOT NULL DEFAULT 'Anonymous Pilgrim/Volunteer',
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'triaged', 'dispatched', 'resolved')),
  assigned_unit TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS population_observations (
  id BIGSERIAL PRIMARY KEY,
  zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  estimated_population INTEGER NOT NULL,
  capacity INTEGER NOT NULL,
  occupancy_pct NUMERIC(6,2) NOT NULL,
  incoming_rate_per_hr INTEGER NOT NULL DEFAULT 0,
  outgoing_rate_per_hr INTEGER NOT NULL DEFAULT 0,
  data_source TEXT NOT NULL DEFAULT 'SIMULATED_TELEMETRY',
  confidence NUMERIC(4,2) NOT NULL DEFAULT 0.85,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS density_observations (
  id BIGSERIAL PRIMARY KEY,
  zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  density_per_sqm NUMERIC(6,2) NOT NULL,
  density_level TEXT NOT NULL,
  congestion_index NUMERIC(5,2) NOT NULL,
  data_source TEXT NOT NULL DEFAULT 'SIMULATED_TELEMETRY',
  confidence NUMERIC(4,2) NOT NULL DEFAULT 0.84,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS crowd_flow_observations (
  id BIGSERIAL PRIMARY KEY,
  corridor_id TEXT NOT NULL,
  corridor_name TEXT NOT NULL,
  from_zone_id TEXT REFERENCES zones(id),
  to_zone_id TEXT REFERENCES zones(id),
  flow_rate_per_min INTEGER NOT NULL,
  velocity_mps NUMERIC(4,2) NOT NULL,
  congestion_level TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  responsible_department TEXT NOT NULL,
  assigned_to TEXT,
  acknowledged_by TEXT,
  acknowledged_at TIMESTAMPTZ,
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  alert_id TEXT REFERENCES alerts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL,
  severity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  responding_unit TEXT NOT NULL,
  assigned_officer TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents_intelligence (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  file_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  summary TEXT NOT NULL,
  extracted_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  uploaded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provider_adapters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'standby',
  mode TEXT NOT NULL DEFAULT 'simulated_fallback',
  last_sync_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
