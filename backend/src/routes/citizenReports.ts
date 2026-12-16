import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const createSchema = z.object({
  title: z.string().min(4).max(160),
  category: z.string().min(2).max(60),
  description: z.string().min(5).max(800),
  zoneId: z.string().nullable().optional(),
  locationName: z.string().min(2).max(140),
  reporterAlias: z.string().max(80).default('Citizen / Volunteer Desk'),
});

const patchSchema = z.object({
  status: z.enum(['submitted', 'triaged', 'dispatched', 'resolved']),
  assignedUnit: z.string().max(140).nullable().optional(),
});

router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.*, z.name as zone_name
       FROM citizen_incident_reports r
       LEFT JOIN zones z ON r.zone_id = z.id
       ORDER BY r.created_at DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    reports: rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      description: r.description,
      zoneId: r.zone_id,
      zoneName: r.zone_name || null,
      locationName: r.location_name,
      latitude: r.latitude !== null ? Number(r.latitude) : null,
      longitude: r.longitude !== null ? Number(r.longitude) : null,
      reporterAlias: r.reporter_alias,
      status: r.status,
      assignedUnit: r.assigned_unit,
      isSimulated: Boolean(r.is_simulated),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

router.post('/', (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const db = getDb();
  const id = `CIT-${Date.now().toString().slice(-4)}`;
  const now = new Date().toISOString();

  let lat = 20.0065;
  let lng = 73.7925;
  if (d.zoneId) {
    const z = db.prepare('SELECT centroid_lat, centroid_lng FROM zones WHERE id = ?').get(d.zoneId) as
      | { centroid_lat: number; centroid_lng: number }
      | undefined;
    if (z) {
      lat = z.centroid_lat;
      lng = z.centroid_lng;
    }
  }

  db.prepare(`
    INSERT INTO citizen_incident_reports (
      id, title, category, description, zone_id, location_name, latitude, longitude,
      reporter_alias, status, is_simulated, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', 1, ?, ?)
  `).run(id, `[SIMULATED] ${d.title}`, d.category, d.description, d.zoneId ?? null, d.locationName, lat, lng, d.reporterAlias, now, now);

  recordAuditLog(req.user!, 'CITIZEN_REPORT_SUBMITTED', 'citizen_report', id);
  res.status(201).json({ id, status: 'submitted' });
});

router.patch('/:id', requirePermission('citizen_reports:write', 'security:write', 'incidents:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update' });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM citizen_incident_reports WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Citizen report not found' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE citizen_incident_reports SET status = ?, assigned_unit = ?, updated_at = ? WHERE id = ?').run(
    parsed.data.status,
    parsed.data.assignedUnit !== undefined ? parsed.data.assignedUnit : existing.assigned_unit,
    now,
    id,
  );

  recordAuditLog(req.user!, 'CITIZEN_REPORT_UPDATED', 'citizen_report', id, { status: parsed.data.status });
  res.json({ ok: true, id, status: parsed.data.status });
});

export default router;
