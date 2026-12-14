import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { eventBus } from '../services/eventBus.js';

const router = Router();
router.use(requireAuth);

const categories = [
  'critical_density',
  'traffic_congestion',
  'medical_emergency',
  'fire_incident',
  'missing_person',
  'blocked_route',
  'infrastructure_issue',
  'operational_warning',
] as const;

const severities = ['critical', 'high', 'medium', 'normal'] as const;

const createAlertSchema = z.object({
  title: z.string().min(4).max(160),
  description: z.string().min(5).max(800),
  category: z.enum(categories),
  severity: z.enum(severities),
  zoneId: z.string().nullable().optional(),
  locationName: z.string().min(2).max(140),
  latitude: z.number().min(19.5).max(20.5).nullable().optional(),
  longitude: z.number().min(73.2).max(74.2).nullable().optional(),
  responsibleDepartment: z.string().min(2).max(140),
});

function mapAlert(r: Record<string, unknown>) {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    severity: r.severity,
    status: r.status,
    zoneId: r.zone_id,
    zoneName: r.zone_name || null,
    locationName: r.location_name,
    latitude: r.latitude !== null ? Number(r.latitude) : null,
    longitude: r.longitude !== null ? Number(r.longitude) : null,
    responsibleDepartment: r.responsible_department,
    assignedTo: r.assigned_to,
    acknowledgedBy: r.acknowledged_by,
    acknowledgedAt: r.acknowledged_at,
    resolvedBy: r.resolved_by,
    resolvedAt: r.resolved_at,
    resolutionNotes: r.resolution_notes,
    isSimulated: Boolean(r.is_simulated),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

router.get('/', (req, res) => {
  const db = getDb();
  const { severity, status, category, zoneId } = req.query;

  let sql = `
    SELECT a.*, z.name as zone_name
    FROM alerts a
    LEFT JOIN zones z ON a.zone_id = z.id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (typeof severity === 'string' && severity !== 'all') {
    sql += ' AND a.severity = ?';
    params.push(severity);
  }
  if (typeof status === 'string' && status !== 'all') {
    sql += ' AND a.status = ?';
    params.push(status);
  }
  if (typeof category === 'string' && category !== 'all') {
    sql += ' AND a.category = ?';
    params.push(category);
  }
  if (typeof zoneId === 'string' && zoneId !== 'all') {
    sql += ' AND a.zone_id = ?';
    params.push(zoneId);
  }

  sql += ' ORDER BY a.created_at DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  res.json({ alerts: rows.map(mapAlert), demoMode: true });
});

router.post('/', requirePermission('alerts:write'), (req: AuthedRequest, res) => {
  const parsed = createAlertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const id = `ALT-${Date.now().toString().slice(-5)}`;
  const now = new Date().toISOString();

  let lat = d.latitude ?? null;
  let lng = d.longitude ?? null;
  if ((lat === null || lng === null) && d.zoneId) {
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
    INSERT INTO alerts (
      id, title, description, category, severity, status, zone_id, location_name,
      latitude, longitude, responsible_department, is_simulated, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    id,
    title,
    d.description,
    d.category,
    d.severity,
    d.zoneId ?? null,
    d.locationName,
    lat,
    lng,
    d.responsibleDepartment,
    now,
    now,
  );

  recordAuditLog(req.user!, 'ALERT_CREATED', 'alert', id, { severity: d.severity, category: d.category });
  const created = db
    .prepare('SELECT a.*, z.name as zone_name FROM alerts a LEFT JOIN zones z ON a.zone_id = z.id WHERE a.id = ?')
    .get(id) as Record<string, unknown>;
  const mapped = mapAlert(created);

  eventBus.publish({ type: 'ALERT_CREATED', payload: mapped, timestamp: now, isSimulated: true });
  res.status(201).json({ alert: mapped });
});

router.post('/:id/acknowledge', requirePermission('alerts:ack', 'alerts:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }

  const now = new Date().toISOString();
  const nextStatus = existing.status === 'active' ? 'acknowledged' : String(existing.status);

  db.prepare(
    'UPDATE alerts SET status = ?, acknowledged_by = ?, acknowledged_at = ?, updated_at = ? WHERE id = ?',
  ).run(nextStatus, req.user!.username, now, now, id);

  recordAuditLog(req.user!, 'ALERT_ACKNOWLEDGED', 'alert', id);
  const updated = mapAlert(
    db
      .prepare('SELECT a.*, z.name as zone_name FROM alerts a LEFT JOIN zones z ON a.zone_id = z.id WHERE a.id = ?')
      .get(id) as Record<string, unknown>,
  );
  eventBus.publish({ type: 'ALERT_UPDATED', payload: updated, timestamp: now, isSimulated: true });
  res.json({ alert: updated });
});

router.post('/:id/assign', requirePermission('alerts:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const assignedTo = typeof req.body?.assignedTo === 'string' ? req.body.assignedTo.trim() : '';
  if (!assignedTo) {
    res.status(400).json({ error: 'assignedTo is required' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE alerts
     SET status = 'assigned', assigned_to = ?,
         acknowledged_by = COALESCE(acknowledged_by, ?),
         acknowledged_at = COALESCE(acknowledged_at, ?),
         updated_at = ?
     WHERE id = ?`,
  ).run(assignedTo, req.user!.username, now, now, id);

  recordAuditLog(req.user!, 'ALERT_ASSIGNED', 'alert', id, { assignedTo });
  const updated = mapAlert(
    db
      .prepare('SELECT a.*, z.name as zone_name FROM alerts a LEFT JOIN zones z ON a.zone_id = z.id WHERE a.id = ?')
      .get(id) as Record<string, unknown>,
  );
  eventBus.publish({ type: 'ALERT_UPDATED', payload: updated, timestamp: now, isSimulated: true });
  res.json({ alert: updated });
});

router.post('/:id/resolve', requirePermission('alerts:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const notes = typeof req.body?.resolutionNotes === 'string' ? req.body.resolutionNotes.trim() : 'Resolved by operator';
  const db = getDb();
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE alerts
     SET status = 'resolved', resolved_by = ?, resolved_at = ?, resolution_notes = ?, updated_at = ?
     WHERE id = ?`,
  ).run(req.user!.username, now, notes, now, id);

  recordAuditLog(req.user!, 'ALERT_RESOLVED', 'alert', id, { resolutionNotes: notes });
  const updated = mapAlert(
    db
      .prepare('SELECT a.*, z.name as zone_name FROM alerts a LEFT JOIN zones z ON a.zone_id = z.id WHERE a.id = ?')
      .get(id) as Record<string, unknown>,
  );
  eventBus.publish({ type: 'ALERT_UPDATED', payload: updated, timestamp: now, isSimulated: true });
  res.json({ alert: updated });
});

const SOP_PLAYBOOKS: Record<string, { label: string; unit: string }> = {
  GATE_THROTTLE: {
    label: 'SOP-01: Sector Gate Inflow Throttling Activated (Demo)',
    unit: 'Sector Gate Crowd Control Wing (Demo)',
  },
  NDRF_EMS_DISPATCH: {
    label: 'SOP-02: Rapid Response & Medical Extraction Dispatched (Demo)',
    unit: 'Joint NDRF / EMS Rapid Unit (Demo)',
  },
  PA_DIVERSION_BROADCAST: {
    label: 'SOP-03: Multilingual PA & Digital Signage Rerouting Broadcast (Demo)',
    unit: 'ICCC Public Communications Desk (Demo)',
  },
  SHUTTLE_REROUTE: {
    label: 'SOP-04: Shuttle Feeder & Perimeter Holding Bay Diversion (Demo)',
    unit: 'Mela Transit & Highway Control (Demo)',
  },
};

router.post('/:id/sop', requirePermission('alerts:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const playbookKey = typeof req.body?.playbook === 'string' ? req.body.playbook : '';
  const playbook = SOP_PLAYBOOKS[playbookKey];
  if (!playbook) {
    res.status(400).json({ error: 'Invalid SOP playbook code' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE alerts
     SET status = CASE WHEN status = 'resolved' THEN 'resolved' ELSE 'assigned' END,
         assigned_to = ?,
         acknowledged_by = COALESCE(acknowledged_by, ?),
         acknowledged_at = COALESCE(acknowledged_at, ?),
         updated_at = ?
     WHERE id = ?`,
  ).run(playbook.unit, req.user!.username, now, now, id);

  recordAuditLog(req.user!, `SOP_EXECUTED_${playbookKey}`, 'alert', id, {
    playbook: playbookKey,
    directive: playbook.label,
  });

  const updated = mapAlert(
    db
      .prepare('SELECT a.*, z.name as zone_name FROM alerts a LEFT JOIN zones z ON a.zone_id = z.id WHERE a.id = ?')
      .get(id) as Record<string, unknown>,
  );
  eventBus.publish({ type: 'ALERT_UPDATED', payload: updated, timestamp: now, isSimulated: true });
  res.json({ alert: updated, directive: playbook.label });
});

export default router;
