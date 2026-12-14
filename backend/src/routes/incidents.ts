import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { eventBus } from '../services/eventBus.js';

const router = Router();
router.use(requireAuth);

const createIncidentSchema = z.object({
  title: z.string().min(4).max(160),
  description: z.string().min(5).max(800),
  type: z.enum([
    'critical_density',
    'traffic_congestion',
    'medical_emergency',
    'fire_incident',
    'missing_person',
    'blocked_route',
    'infrastructure_issue',
    'operational_warning',
  ]),
  severity: z.enum(['critical', 'high', 'medium', 'normal']),
  zoneId: z.string().nullable().optional(),
  locationName: z.string().min(2).max(140),
  latitude: z.number().min(19.5).max(20.5).optional(),
  longitude: z.number().min(73.2).max(74.2).optional(),
  respondingUnit: z.string().min(2).max(140),
  assignedOfficer: z.string().max(120).nullable().optional(),
  alertId: z.string().nullable().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['open', 'dispatched', 'on_site', 'contained', 'closed']),
  respondingUnit: z.string().min(2).max(140).optional(),
  assignedOfficer: z.string().max(120).nullable().optional(),
});

function mapIncident(r: Record<string, unknown>) {
  return {
    id: r.id,
    alertId: r.alert_id,
    title: r.title,
    description: r.description,
    type: r.type,
    severity: r.severity,
    status: r.status,
    zoneId: r.zone_id,
    zoneName: r.zone_name || null,
    locationName: r.location_name,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    respondingUnit: r.responding_unit,
    assignedOfficer: r.assigned_officer,
    isSimulated: Boolean(r.is_simulated),
    reportedAt: r.reported_at,
    updatedAt: r.updated_at,
  };
}

router.get('/', (req, res) => {
  const db = getDb();
  const { status, severity } = req.query;

  let sql = `
    SELECT i.*, z.name as zone_name
    FROM incidents i
    LEFT JOIN zones z ON i.zone_id = z.id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (typeof status === 'string' && status !== 'all') {
    sql += ' AND i.status = ?';
    params.push(status);
  }
  if (typeof severity === 'string' && severity !== 'all') {
    sql += ' AND i.severity = ?';
    params.push(severity);
  }

  sql += ' ORDER BY i.reported_at DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ incidents: rows.map(mapIncident), demoMode: true });
});

router.post('/', requirePermission('incidents:write'), (req: AuthedRequest, res) => {
  const parsed = createIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const id = `INC-${Date.now().toString().slice(-4)}`;
  const now = new Date().toISOString();

  let lat = d.latitude ?? 20.0065;
  let lng = d.longitude ?? 73.7925;
  if ((!d.latitude || !d.longitude) && d.zoneId) {
    const z = db.prepare('SELECT centroid_lat, centroid_lng FROM zones WHERE id = ?').get(d.zoneId) as
      | { centroid_lat: number; centroid_lng: number }
      | undefined;
    if (z) {
      lat = z.centroid_lat;
      lng = z.centroid_lng;
    }
  }

  const title = d.title.startsWith('[SIMULATED]') ? d.title : `[SIMULATED] ${d.title}`;

  db.prepare(`
    INSERT INTO incidents (
      id, alert_id, title, description, type, severity, status, zone_id,
      location_name, latitude, longitude, responding_unit, assigned_officer,
      is_simulated, reported_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    id,
    d.alertId ?? null,
    title,
    d.description,
    d.type,
    d.severity,
    d.zoneId ?? null,
    d.locationName,
    lat,
    lng,
    d.respondingUnit,
    d.assignedOfficer ?? null,
    now,
    now,
  );

  recordAuditLog(req.user!, 'INCIDENT_CREATED', 'incident', id, { severity: d.severity, type: d.type });
  const created = mapIncident(
    db
      .prepare('SELECT i.*, z.name as zone_name FROM incidents i LEFT JOIN zones z ON i.zone_id = z.id WHERE i.id = ?')
      .get(id) as Record<string, unknown>,
  );
  eventBus.publish({ type: 'INCIDENT_CREATED', payload: created, timestamp: now, isSimulated: true });
  res.status(201).json({ incident: created });
});

router.patch('/:id/status', requirePermission('incidents:update', 'incidents:write'), (req: AuthedRequest, res) => {
  const parsed = updateStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE incidents
     SET status = ?, responding_unit = ?, assigned_officer = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    d.status,
    d.respondingUnit ?? existing.responding_unit,
    d.assignedOfficer !== undefined ? d.assignedOfficer : existing.assigned_officer,
    now,
    id,
  );

  recordAuditLog(req.user!, 'INCIDENT_STATUS_UPDATED', 'incident', id, { status: d.status });
  const updated = mapIncident(
    db
      .prepare('SELECT i.*, z.name as zone_name FROM incidents i LEFT JOIN zones z ON i.zone_id = z.id WHERE i.id = ?')
      .get(id) as Record<string, unknown>,
  );
  eventBus.publish({ type: 'INCIDENT_UPDATED', payload: updated, timestamp: now, isSimulated: true });
  res.json({ incident: updated });
});

export default router;
