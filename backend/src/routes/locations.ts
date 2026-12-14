import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { eventBus } from '../services/eventBus.js';

const router = Router();
router.use(requireAuth);

const categories = [
  'ghat',
  'temple',
  'hospital',
  'medical_camp',
  'police_station',
  'fire_station',
  'bus_stop',
  'guesthouse',
  'restaurant',
  'hotel',
  'parking',
  'toilet',
  'drinking_water',
  'gate',
  'control_room',
] as const;

const statuses = ['operational', 'limited', 'congested', 'closed'] as const;

const locationCreateSchema = z.object({
  name: z.string().min(2).max(140),
  category: z.enum(categories),
  zoneId: z.string().nullable().optional(),
  address: z.string().min(3).max(240),
  latitude: z.number().min(19.5).max(20.5),
  longitude: z.number().min(73.2).max(74.2),
  status: z.enum(statuses).default('operational'),
  contactInfo: z.string().max(120).nullable().optional(),
  capacity: z.number().int().min(0).max(500000).nullable().optional(),
});

const locationUpdateSchema = locationCreateSchema.partial();

router.get('/', (req, res) => {
  const db = getDb();
  const { category, zoneId, status, q } = req.query;

  let sql = `
    SELECT l.*, z.name as zone_name
    FROM locations l
    LEFT JOIN zones z ON l.zone_id = z.id
    WHERE 1=1
  `;
  const params: Array<string> = [];

  if (typeof category === 'string' && category !== 'all') {
    sql += ' AND l.category = ?';
    params.push(category);
  }
  if (typeof zoneId === 'string' && zoneId !== 'all') {
    sql += ' AND l.zone_id = ?';
    params.push(zoneId);
  }
  if (typeof status === 'string' && status !== 'all') {
    sql += ' AND l.status = ?';
    params.push(status);
  }
  if (typeof q === 'string' && q.trim()) {
    sql += ' AND (LOWER(l.name) LIKE ? OR LOWER(l.address) LIKE ?)';
    const like = `%${q.trim().toLowerCase()}%`;
    params.push(like, like);
  }

  sql += ' ORDER BY l.name ASC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  const locations = rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    zoneId: r.zone_id,
    zoneName: r.zone_name || null,
    address: r.address,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    status: r.status,
    contactInfo: r.contact_info,
    capacity: r.capacity !== null ? Number(r.capacity) : null,
    verificationStatus: r.verification_status,
    isSimulated: Boolean(r.is_simulated),
    updatedAt: r.updated_at,
  }));

  res.json({ locations, demoMode: true });
});

router.post('/', requirePermission('locations:write'), (req: AuthedRequest, res) => {
  const parsed = locationCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const id = `LOC-${Date.now().toString().slice(-5)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO locations (
      id, name, category, zone_id, address, latitude, longitude, status,
      contact_info, capacity, verification_status, is_simulated, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DEMONSTRATION_ONLY', 1, ?)
  `).run(
    id,
    d.name,
    d.category,
    d.zoneId ?? null,
    d.address,
    d.latitude,
    d.longitude,
    d.status,
    d.contactInfo ?? null,
    d.capacity ?? null,
    now,
  );

  recordAuditLog(req.user!, 'LOCATION_CREATED', 'location', id, { name: d.name, category: d.category });
  eventBus.publish({ type: 'LOCATION_UPDATED', payload: { id, action: 'created' }, timestamp: now, isSimulated: true });

  const created = db
    .prepare('SELECT l.*, z.name as zone_name FROM locations l LEFT JOIN zones z ON l.zone_id = z.id WHERE l.id = ?')
    .get(id);
  res.status(201).json({ location: created });
});

router.put('/:id', requirePermission('locations:write'), (req: AuthedRequest, res) => {
  const parsed = locationUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM locations WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Location not found' });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE locations
    SET name = ?, category = ?, zone_id = ?, address = ?, latitude = ?, longitude = ?,
        status = ?, contact_info = ?, capacity = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.name ?? existing.name,
    d.category ?? existing.category,
    d.zoneId !== undefined ? d.zoneId : existing.zone_id,
    d.address ?? existing.address,
    d.latitude ?? existing.latitude,
    d.longitude ?? existing.longitude,
    d.status ?? existing.status,
    d.contactInfo !== undefined ? d.contactInfo : existing.contact_info,
    d.capacity !== undefined ? d.capacity : existing.capacity,
    now,
    id,
  );

  recordAuditLog(req.user!, 'LOCATION_UPDATED', 'location', id, { changes: d });
  eventBus.publish({ type: 'LOCATION_UPDATED', payload: { id, action: 'updated' }, timestamp: now, isSimulated: true });

  const updated = db
    .prepare('SELECT l.*, z.name as zone_name FROM locations l LEFT JOIN zones z ON l.zone_id = z.id WHERE l.id = ?')
    .get(id);
  res.json({ location: updated });
});

router.delete('/:id', requirePermission('locations:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT id, name FROM locations WHERE id = ?').get(id) as
    | { id: string; name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Location not found' });
    return;
  }

  db.prepare('DELETE FROM locations WHERE id = ?').run(id);
  const now = new Date().toISOString();
  recordAuditLog(req.user!, 'LOCATION_DELETED', 'location', id, { name: existing.name });
  eventBus.publish({ type: 'LOCATION_UPDATED', payload: { id, action: 'deleted' }, timestamp: now, isSimulated: true });

  res.json({ deleted: true, id });
});

export default router;
