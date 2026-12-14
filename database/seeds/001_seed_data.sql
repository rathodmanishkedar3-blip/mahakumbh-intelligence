-- MAHAKUMBH INTELLIGENCE — PostgreSQL Seed Script (Demonstration Mode)
-- Note: Passwords should be seeded using scrypt hashes via backend seed script (npm run seed).

INSERT INTO roles (id, name, description, permissions) VALUES
  ('super_admin', 'Super Administrator', 'Full platform, user, system settings, and operational control.', '["*"]'),
  ('command_admin', 'Command Center Administrator', 'Full operational control over zones, locations, alerts, incidents, and analytics.', '["dashboard:read","gis:read","population:read","density:read","density:config","movement:read","locations:write","zones:write","alerts:write","incidents:write","analytics:export"]'),
  ('zone_officer', 'Zone Officer', 'Manage assigned sector locations, acknowledge alerts, and update field incidents.', '["dashboard:read","gis:read","population:read","density:read","movement:read","locations:write","alerts:ack","incidents:update"]'),
  ('emergency_operator', 'Emergency Response Operator', 'Create, acknowledge, assign, and resolve emergency alerts and incidents.', '["dashboard:read","gis:read","population:read","density:read","movement:read","alerts:write","incidents:write"]'),
  ('observer', 'Read-only Observer', 'Read-only situational awareness access across dashboards, GIS, and reports.', '["dashboard:read","gis:read","population:read","density:read","movement:read","analytics:read"]')
ON CONFLICT (id) DO NOTHING;

INSERT INTO system_settings (key, value, updated_by) VALUES
  ('density_thresholds', '{"lowMaxPct": 50, "moderateMaxPct": 75, "highMaxPct": 90, "criticalMinPct": 90, "warningSqmDensity": 3.5, "criticalSqmDensity": 5.0}', 'system_seed'),
  ('simulation_config', '{"demoMode": true, "enabled": true, "intervalMs": 5000, "autoGenerateAlerts": true}', 'system_seed'),
  ('data_connectors', '{"cctvAnalytics": {"status": "standby_adapter", "mode": "simulated"}, "iotSensors": {"status": "standby_adapter", "mode": "simulated"}, "officialFeed": {"status": "disconnected", "mode": "demo_fallback"}}', 'system_seed')
ON CONFLICT (key) DO NOTHING;
