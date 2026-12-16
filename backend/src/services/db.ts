import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(env.sqlitePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(env.sqlitePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initSchema(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      permissions_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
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
      status TEXT NOT NULL DEFAULT 'active',
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS zones (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      sector TEXT NOT NULL,
      description TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      current_population INTEGER NOT NULL DEFAULT 0,
      occupancy_pct REAL NOT NULL DEFAULT 0,
      density_per_sqm REAL NOT NULL DEFAULT 0,
      density_status TEXT NOT NULL DEFAULT 'low',
      incoming_rate_per_hr INTEGER NOT NULL DEFAULT 0,
      outgoing_rate_per_hr INTEGER NOT NULL DEFAULT 0,
      responsible_department TEXT NOT NULL,
      boundary_geojson TEXT NOT NULL,
      centroid_lat REAL NOT NULL,
      centroid_lng REAL NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'SIMULATED_TELEMETRY',
      confidence REAL NOT NULL DEFAULT 0.86,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
      address TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'operational',
      contact_info TEXT,
      capacity INTEGER,
      verification_status TEXT NOT NULL DEFAULT 'DEMONSTRATION_ONLY',
      is_simulated INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS population_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
      estimated_population INTEGER NOT NULL,
      capacity INTEGER NOT NULL,
      occupancy_pct REAL NOT NULL,
      incoming_rate_per_hr INTEGER NOT NULL DEFAULT 0,
      outgoing_rate_per_hr INTEGER NOT NULL DEFAULT 0,
      data_source TEXT NOT NULL DEFAULT 'SIMULATED_TELEMETRY',
      confidence REAL NOT NULL DEFAULT 0.86,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      observed_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pop_obs_zone_time ON population_observations (zone_id, observed_at);

    CREATE TABLE IF NOT EXISTS density_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
      density_per_sqm REAL NOT NULL,
      density_level TEXT NOT NULL,
      congestion_index REAL NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'SIMULATED_TELEMETRY',
      confidence REAL NOT NULL DEFAULT 0.85,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      observed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crowd_flow_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      corridor_id TEXT NOT NULL,
      corridor_name TEXT NOT NULL,
      from_zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
      to_zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
      flow_rate_per_min INTEGER NOT NULL,
      velocity_mps REAL NOT NULL,
      congestion_level TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      observed_at TEXT NOT NULL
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
      latitude REAL,
      longitude REAL,
      responsible_department TEXT NOT NULL,
      assigned_to TEXT,
      acknowledged_by TEXT,
      acknowledged_at TEXT,
      resolved_by TEXT,
      resolved_at TEXT,
      resolution_notes TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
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
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      responding_unit TEXT NOT NULL,
      assigned_officer TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      reported_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facilities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
      address TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'operational',
      verification_status TEXT NOT NULL DEFAULT 'DEMONSTRATION_ONLY',
      provenance TEXT NOT NULL DEFAULT 'SIMULATED_MELA_SEED',
      contact TEXT,
      hours TEXT,
      meta_json TEXT NOT NULL DEFAULT '{}',
      is_simulated INTEGER NOT NULL DEFAULT 1,
      verified_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS citilinc_stops (
      id TEXT PRIMARY KEY,
      facility_id TEXT REFERENCES facilities(id) ON DELETE CASCADE,
      stop_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      shelter INTEGER NOT NULL DEFAULT 0,
      accessibility TEXT,
      status TEXT NOT NULL DEFAULT 'operational',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS citilinc_routes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      corridor TEXT NOT NULL,
      frequency_note TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS citilinc_route_stops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id TEXT NOT NULL REFERENCES citilinc_routes(id) ON DELETE CASCADE,
      stop_id TEXT NOT NULL REFERENCES citilinc_stops(id) ON DELETE CASCADE,
      sequence_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS citizen_incident_reports (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
      location_name TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      reporter_alias TEXT NOT NULL DEFAULT 'Anonymous Pilgrim/Volunteer',
      status TEXT NOT NULL DEFAULT 'submitted',
      assigned_unit TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents_intelligence (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      file_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      summary TEXT NOT NULL,
      extracted_sections_json TEXT NOT NULL DEFAULT '[]',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_adapters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'standby',
      mode TEXT NOT NULL DEFAULT 'simulated_fallback',
      last_sync_at TEXT
    );
  `);
}
