-- MAHAKUMBH INTELLIGENCE — PostgreSQL + PostGIS Schema
-- Target Event: Nashik-Trimbakeshwar Simhastha Kumbh Mela 2027
-- Note: Demonstration prototype schema supporting PostGIS spatial columns & temporal observations.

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

CREATE INDEX IF NOT EXISTS idx_zones_geom ON zones USING GIST (boundary_geom);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'ghat', 'temple', 'hospital', 'medical_camp', 'police_station',
    'fire_station', 'bus_stop', 'guesthouse', 'restaurant', 'hotel',
    'parking', 'toilet', 'drinking_water', 'gate', 'control_room'
  )),
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326),
  status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational', 'limited', 'congested', 'closed')),
  contact_info TEXT,
  capacity INTEGER,
  verification_status TEXT NOT NULL DEFAULT 'DEMONSTRATION_ONLY',
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_locations_geom ON locations USING GIST (geom);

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

CREATE INDEX IF NOT EXISTS idx_pop_obs_zone_time ON population_observations (zone_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS density_observations (
  id BIGSERIAL PRIMARY KEY,
  zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  density_per_sqm NUMERIC(6,2) NOT NULL,
  density_level TEXT NOT NULL CHECK (density_level IN ('low', 'moderate', 'high', 'critical')),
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
  congestion_level TEXT NOT NULL CHECK (congestion_level IN ('free', 'moderate', 'heavy', 'bottleneck')),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'critical_density', 'traffic_congestion', 'medical_emergency', 'fire_incident',
    'missing_person', 'blocked_route', 'infrastructure_issue', 'operational_warning'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'normal')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'assigned', 'resolved')),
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
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'normal')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dispatched', 'on_site', 'contained', 'closed')),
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
