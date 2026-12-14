import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { classifyDensity } from '../services/seedData.js';
import { getThresholds } from '../services/simulator.js';
import { eventBus } from '../services/eventBus.js';

const router = Router();
router.use(requireAuth);

const zoneCreateSchema = z.object({
  code: z.string().min(2).max(16),
  name: z.string().min(3).max(120),
  sector: z.string().min(2).max(80),
  description: z.string().min(3).max(500),
  capacity: z.number().int().min(500).max(5000000),
  currentPopulation: z.number().int().min(0).max(5000000).optional(),
  responsibleDepartment: z.string().min(3).max(140),
  centroidLat: z.number().min(19.5).max(20.5),
  centroidLng: z.number().min(73.2).max(74.2),
  radiusDeg: z.number().min(0.002).max(0.03).optional(),
});

const zoneUpdateSchema = zoneCreateSchema.partial();

function makeBoxPolygon(lat: number, lng: number, d = 0.0065) {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [Number((lng - d).toFixed(5)), Number((lat + d).toFixed(5))],
        [Number((lng + d).toFixed(5)), Number((lat + d).toFixed(5))],
        [Number((lng + d).toFixed(5)), Number((lat - d).toFixed(5))],
        [Number((lng - d).toFixed(5)), Number((lat - d).toFixed(5))],
        [Number((lng - d).toFixed(5)), Number((lat + d).toFixed(5))],
      ],
    ],
  };
}

function mapZoneRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    sector: r.sector,
    description: r.description,
    capacity: Number(r.capacity),
    currentPopulation: Number(r.current_population),
    occupancyPct: Number(r.occupancy_pct),
    densityPerSqm: Number(r.density_per_sqm),
    densityStatus: r.density_status,
    incomingRatePerHr: Number(r.incoming_rate_per_hr),
    outgoingRatePerHr: Number(r.outgoing_rate_per_hr),
    responsibleDepartment: r.responsible_department,
    boundaryGeojson: JSON.parse(String(r.boundary_geojson)),
    centroidLat: Number(r.centroid_lat),
    centroidLng: Number(r.centroid_lng),
    dataSource: r.data_source,
    confidence: Number(r.confidence),
    isSimulated: Boolean(r.is_simulated),
    updatedAt: r.updated_at,
  };
}

router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM zones ORDER BY code ASC').all() as Array<Record<string, unknown>>;
  const locCounts = db
    .prepare('SELECT zone_id, COUNT(*) as cnt FROM locations GROUP BY zone_id')
    .all() as Array<{ zone_id: string; cnt: number }>;
  const countMap = new Map(locCounts.map((l) => [l.zone_id, l.cnt]));

  const zones = rows.map((r) => ({
    ...mapZoneRow(r),
    locationCount: countMap.get(String(r.id)) || 0,
  }));
  res.json({ zones, demoMode: true });
});

router.get('/:id', (req, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const row = db.prepare('SELECT * FROM zones WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Zone not found' });
    return;
  }
  const locations = db.prepare('SELECT * FROM locations WHERE zone_id = ?').all(id);
  res.json({ zone: mapZoneRow(row), locations, demoMode: true });
});

router.post('/', requirePermission('zones:write'), (req: AuthedRequest, res) => {
  const parsed = zoneCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const db = getDb();
  const existing = db.prepare('SELECT id FROM zones WHERE code = ?').get(d.code);
  if (existing) {
    res.status(409).json({ error: `Zone code ${d.code} already exists` });
    return;
  }

  const now = new Date().toISOString();
  const id = d.code.toUpperCase();
  const pop = d.currentPopulation ?? Math.round(d.capacity * 0.35);
  const occPct = Number(((pop / d.capacity) * 100).toFixed(1));
  const status = classifyDensity(occPct, getThresholds());
  const densitySqm = Number(Math.max(0.6, (occPct / 100) * 5.6).toFixed(2));
  const poly = makeBoxPolygon(d.centroidLat, d.centroidLng, d.radiusDeg ?? 0.0065);

  db.prepare(`
    INSERT INTO zones (
      id, code, name, sector, description, capacity, current_population, occupancy_pct,
      density_per_sqm, density_status, incoming_rate_per_hr, outgoing_rate_per_hr,
      responsible_department, boundary_geojson, centroid_lat, centroid_lng,
      data_source, confidence, is_simulated, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SIMULATED_ADMIN_ZONE', 0.85, 1, ?)
  `).run(
    id,
    id,
    d.name,
    d.sector,
    d.description,
    d.capacity,
    pop,
    occPct,
    densitySqm,
    status,
    4500,
    4100,
    d.responsibleDepartment,
    JSON.stringify(poly),
    d.centroidLat,
    d.centroidLng,
    now,
  );

  recordAuditLog(req.user!, 'ZONE_CREATED', 'zone', id, { name: d.name, capacity: d.capacity });
  eventBus.publish({ type: 'ZONE_UPDATED', payload: { id, action: 'created' }, timestamp: now, isSimulated: true });

  const created = db.prepare('SELECT * FROM zones WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ zone: mapZoneRow(created) });
});

router.put('/:id', requirePermission('zones:write'), (req: AuthedRequest, res) => {
  const parsed = zoneUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM zones WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Zone not found' });
    return;
  }

  const d = parsed.data;
  const capacity = d.capacity ?? Number(existing.capacity);
  const currentPop = d.currentPopulation ?? Number(existing.current_population);
  const occPct = Number(((currentPop / capacity) * 100).toFixed(1));
  const status = classifyDensity(occPct, getThresholds());
  const densitySqm = Number(Math.max(0.6, (occPct / 100) * 5.6).toFixed(2));
  const lat = d.centroidLat ?? Number(existing.centroid_lat);
  const lng = d.centroidLng ?? Number(existing.centroid_lng);
  const poly =
    d.centroidLat !== undefined || d.centroidLng !== undefined
      ? JSON.stringify(makeBoxPolygon(lat, lng, d.radiusDeg ?? 0.0065))
      : String(existing.boundary_geojson);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE zones
    SET name = ?, sector = ?, description = ?, capacity = ?, current_population = ?,
        occupancy_pct = ?, density_per_sqm = ?, density_status = ?,
        responsible_department = ?, boundary_geojson = ?, centroid_lat = ?, centroid_lng = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.name ?? existing.name,
    d.sector ?? existing.sector,
    d.description ?? existing.description,
    capacity,
    currentPop,
    occPct,
    densitySqm,
    status,
    d.responsibleDepartment ?? existing.responsible_department,
    poly,
    lat,
    lng,
    now,
    id,
  );

  recordAuditLog(req.user!, 'ZONE_UPDATED', 'zone', id, { changes: d });
  eventBus.publish({ type: 'ZONE_UPDATED', payload: { id, action: 'updated' }, timestamp: now, isSimulated: true });

  const updated = db.prepare('SELECT * FROM zones WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ zone: mapZoneRow(updated) });
});

router.delete('/:id', requirePermission('zones:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT id, name FROM zones WHERE id = ?').get(id) as
    | { id: string; name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Zone not found' });
    return;
  }

  db.prepare('DELETE FROM zones WHERE id = ?').run(id);
  const now = new Date().toISOString();
  recordAuditLog(req.user!, 'ZONE_DELETED', 'zone', id, { name: existing.name });
  eventBus.publish({ type: 'ZONE_UPDATED', payload: { id, action: 'deleted' }, timestamp: now, isSimulated: true });

  res.json({ deleted: true, id });
});

export default router;
