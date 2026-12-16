import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const stopSchema = z.object({
  name: z.string().min(2).max(140),
  stopCode: z.string().min(2).max(32),
  latitude: z.number().min(19.5).max(20.5),
  longitude: z.number().min(73.2).max(74.2),
  shelter: z.boolean().default(true),
  accessibility: z.string().default('Standard bay'),
});

const routeSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(3).max(160),
  corridor: z.string().min(3).max(120),
  frequencyNote: z.string().min(3).max(200),
  stopIds: z.array(z.string()).default([]),
});

router.get('/', (_req, res) => {
  const db = getDb();
  const stops = db.prepare('SELECT * FROM citilinc_stops ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  const routes = db.prepare('SELECT * FROM citilinc_routes ORDER BY code ASC').all() as Array<Record<string, unknown>>;
  const seqs = db
    .prepare(
      `SELECT rs.route_id, rs.sequence_order, s.id as stop_id, s.stop_code, s.name, s.latitude, s.longitude
       FROM citilinc_route_stops rs
       JOIN citilinc_stops s ON rs.stop_id = s.id
       ORDER BY rs.route_id, rs.sequence_order ASC`,
    )
    .all() as Array<Record<string, unknown>>;

  const seqMap = new Map<string, Array<Record<string, unknown>>>();
  for (const s of seqs) {
    const rid = String(s.route_id);
    const list = seqMap.get(rid) || [];
    list.push(s);
    seqMap.set(rid, list);
  }

  res.json({
    demoMode: true,
    officialChannels: {
      website: 'https://citilinc.nmc.gov.in/',
      androidApp: 'https://play.google.com/store/search?q=CITILINC+Nashik&c=apps',
      iosApp: 'https://apps.apple.com/in/search?term=CITILINC%20Nashik',
      agency: 'Nashik Mahanagar Parivahan Mahamandal Ltd (NMPML / CITILINC)',
    },
    adapterReadiness: {
      gtfsStatic: 'standby_adapter',
      liveBusGpsEta: 'not_connected (no fabricated live ETAs shown)',
    },
    stops: stops.map((s) => ({
      id: s.id,
      facilityId: s.facility_id,
      stopCode: s.stop_code,
      name: s.name,
      latitude: Number(s.latitude),
      longitude: Number(s.longitude),
      shelter: Boolean(s.shelter),
      accessibility: s.accessibility,
      status: s.status,
      updatedAt: s.updated_at,
    })),
    routes: routes.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      corridor: r.corridor,
      frequencyNote: r.frequencyNote ?? r.frequency_note,
      status: r.status,
      stops: seqMap.get(String(r.id)) || [],
    })),
  });
});

router.post('/stops', requirePermission('transport:write', 'facilities:write'), (req: AuthedRequest, res) => {
  const parsed = stopSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stop payload', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const db = getDb();
  const id = `STOP-${Date.now().toString().slice(-5)}`;
  const facId = `FAC-${Date.now().toString().slice(-5)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO facilities (id, name, category, address, latitude, longitude, status, verification_status, provenance, is_simulated, updated_at)
    VALUES (?, ?, 'citilinc_bus_stop', 'Nashik CITILINC Corridor (Admin Entry)', ?, ?, 'operational', 'DEMONSTRATION_ONLY', 'TRANSPORT_ADMIN_ENTRY', 1, ?)
  `).run(facId, d.name, d.latitude, d.longitude, now);

  db.prepare(`
    INSERT INTO citilinc_stops (id, facility_id, stop_code, name, latitude, longitude, shelter, accessibility, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'operational', ?)
  `).run(id, facId, d.stopCode, d.name, d.latitude, d.longitude, d.shelter ? 1 : 0, d.accessibility, now);

  recordAuditLog(req.user!, 'CITILINC_STOP_CREATED', 'citilinc_stop', id, { name: d.name });
  res.status(201).json({ id, stopCode: d.stopCode, name: d.name });
});

router.post('/routes', requirePermission('transport:write', 'facilities:write'), (req: AuthedRequest, res) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid route payload', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const db = getDb();
  const id = `R-${Date.now().toString().slice(-4)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO citilinc_routes (id, code, name, corridor, frequency_note, status, updated_at)
    VALUES (?, ?, ?, ?, ?, 'active', ?)
  `).run(id, d.code, d.name, d.corridor, d.frequencyNote, now);

  const insSeq = db.prepare('INSERT INTO citilinc_route_stops (route_id, stop_id, sequence_order) VALUES (?, ?, ?)');
  d.stopIds.forEach((sid, idx) => insSeq.run(id, sid, idx + 1));

  recordAuditLog(req.user!, 'CITILINC_ROUTE_CREATED', 'citilinc_route', id, { code: d.code });
  res.status(201).json({ id, code: d.code, name: d.name });
});

export default router;
