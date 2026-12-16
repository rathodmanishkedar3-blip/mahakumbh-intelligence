import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { eventBus } from '../services/eventBus.js';

const router = Router();
router.use(requireAuth);

export const CATEGORIES_16 = [
  'citilinc_bus_stop',
  'hospital',
  'emergency_medical_centre',
  'guesthouse',
  'restaurant',
  'hotel',
  'lodge_dharamshala',
  'police_station',
  'police_assistance_booth',
  'fire_station',
  'parking',
  'public_toilet',
  'drinking_water',
  'lost_and_found',
  'tourist_info',
  'control_room',
] as const;

const createFacilitySchema = z.object({
  name: z.string().min(2).max(160),
  category: z.enum(CATEGORIES_16),
  zoneId: z.string().nullable().optional(),
  address: z.string().min(3).max(260),
  latitude: z.number().min(19.5).max(20.5),
  longitude: z.number().min(73.2).max(74.2),
  status: z.enum(['operational', 'limited', 'congested', 'closed']).default('operational'),
  contact: z.string().max(120).nullable().optional(),
  hours: z.string().max(120).nullable().optional(),
  meta: z.record(z.unknown()).optional(),
});

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseRfc4180Csv(csvText: string): Array<Record<string, string>> {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) lines.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) lines.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) lines.push(row);
  }

  const dataLines = lines.filter((r) => !r[0]?.startsWith('#'));
  if (dataLines.length < 2) return [];
  const headers = dataLines[0].map((h) => h.toLowerCase());
  return dataLines.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });
}

function mapFacilityRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    zoneId: r.zone_id,
    zoneName: r.zone_name || null,
    address: r.address,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    status: r.status,
    verificationStatus: r.verification_status,
    provenance: r.provenance,
    contact: r.contact,
    hours: r.hours,
    meta: JSON.parse(String(r.meta_json || '{}')),
    isSimulated: Boolean(r.is_simulated),
    verifiedAt: r.verified_at,
    updatedAt: r.updated_at,
  };
}

router.get('/adapters', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM provider_adapters ORDER BY id ASC').all();
  res.json({ adapters: rows });
});

router.get('/export-csv', (req, res) => {
  const db = getDb();
  const category = typeof req.query.category === 'string' ? req.query.category : 'all';
  let sql = 'SELECT id, name, category, zone_id, address, latitude, longitude, status, verification_status, provenance, contact, hours FROM facilities';
  const params: string[] = [];
  if (category !== 'all') {
    sql += ' WHERE category = ?';
    params.push(category);
  }
  sql += ' ORDER BY category, name';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const headers = ['id', 'name', 'category', 'zone_id', 'address', 'latitude', 'longitude', 'status', 'verification_status', 'provenance', 'contact', 'hours'];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [
    `# Kumbh 360 Facilities Export (${new Date().toISOString()})`,
    headers.join(','),
    ...rows.map((r) => headers.map((h) => esc(r[h])).join(',')),
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="kumbh360-facilities.csv"');
  res.send(csv);
});

router.get('/', (req, res) => {
  const db = getDb();
  const { category, zoneId, verificationStatus, q, lat, lng, radiusKm } = req.query;

  let sql = `
    SELECT f.*, z.name as zone_name
    FROM facilities f
    LEFT JOIN zones z ON f.zone_id = z.id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (typeof category === 'string' && category !== 'all') {
    sql += ' AND f.category = ?';
    params.push(category);
  }
  if (typeof zoneId === 'string' && zoneId !== 'all') {
    sql += ' AND f.zone_id = ?';
    params.push(zoneId);
  }
  if (typeof verificationStatus === 'string' && verificationStatus !== 'all') {
    sql += ' AND f.verification_status = ?';
    params.push(verificationStatus);
  }
  if (typeof q === 'string' && q.trim()) {
    const like = `%${q.trim().toLowerCase()}%`;
    sql += ' AND (LOWER(f.name) LIKE ? OR LOWER(f.address) LIKE ? OR LOWER(f.meta_json) LIKE ?)';
    params.push(like, like, like);
  }

  sql += ' ORDER BY f.category ASC, f.name ASC';
  let items = (db.prepare(sql).all(...params) as Array<Record<string, unknown>>).map(mapFacilityRow);

  const uLat = typeof lat === 'string' ? Number(lat) : NaN;
  const uLng = typeof lng === 'string' ? Number(lng) : NaN;
  const maxKm = typeof radiusKm === 'string' ? Number(radiusKm) : NaN;

  if (!Number.isNaN(uLat) && !Number.isNaN(uLng)) {
    items = items
      .map((item) => ({
        ...item,
        distanceKm: Number(haversineKm(uLat, uLng, item.latitude, item.longitude).toFixed(2)),
      }))
      .filter((item) => (Number.isNaN(maxKm) ? true : item.distanceKm <= maxKm))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  const categoryCounts = db
    .prepare('SELECT category, COUNT(*) as count FROM facilities GROUP BY category')
    .all() as Array<{ category: string; count: number }>;

  res.json({ facilities: items, categoryCounts, demoMode: true });
});

router.post('/', requirePermission('facilities:write', 'locations:write'), (req: AuthedRequest, res) => {
  const parsed = createFacilitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const db = getDb();
  const id = `FAC-${Date.now().toString().slice(-5)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO facilities (
      id, name, category, zone_id, address, latitude, longitude, status,
      verification_status, provenance, contact, hours, meta_json, is_simulated, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DEMONSTRATION_ONLY', 'ADMIN_MANUAL_ENTRY', ?, ?, ?, 1, ?)
  `).run(
    id,
    d.name,
    d.category,
    d.zoneId ?? null,
    d.address,
    d.latitude,
    d.longitude,
    d.status,
    d.contact ?? null,
    d.hours ?? null,
    JSON.stringify(d.meta || {}),
    now,
  );

  recordAuditLog(req.user!, 'FACILITY_CREATED', 'facility', id, { name: d.name, category: d.category });
  eventBus.publish({ type: 'LOCATION_UPDATED', payload: { id, action: 'facility_created' }, timestamp: now, isSimulated: true });

  const created = db
    .prepare('SELECT f.*, z.name as zone_name FROM facilities f LEFT JOIN zones z ON f.zone_id = z.id WHERE f.id = ?')
    .get(id) as Record<string, unknown>;
  res.status(201).json({ facility: mapFacilityRow(created) });
});

router.put('/:id', requirePermission('facilities:write', 'locations:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const parsed = createFacilitySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM facilities WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Facility not found' });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE facilities
    SET name = ?, category = ?, zone_id = ?, address = ?, latitude = ?, longitude = ?,
        status = ?, contact = ?, hours = ?, meta_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    d.name ?? existing.name,
    d.category ?? existing.category,
    d.zoneId !== undefined ? d.zoneId : existing.zone_id,
    d.address ?? existing.address,
    d.latitude ?? existing.latitude,
    d.longitude ?? existing.longitude,
    d.status ?? existing.status,
    d.contact !== undefined ? d.contact : existing.contact,
    d.hours !== undefined ? d.hours : existing.hours,
    d.meta ? JSON.stringify(d.meta) : existing.meta_json,
    now,
    id,
  );

  recordAuditLog(req.user!, 'FACILITY_UPDATED', 'facility', id);
  const updated = db
    .prepare('SELECT f.*, z.name as zone_name FROM facilities f LEFT JOIN zones z ON f.zone_id = z.id WHERE f.id = ?')
    .get(id) as Record<string, unknown>;
  res.json({ facility: mapFacilityRow(updated) });
});

router.patch('/:id/verify', requirePermission('facilities:write', 'locations:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const verificationStatus =
    typeof req.body?.verificationStatus === 'string' ? req.body.verificationStatus : 'VERIFIED_ADMIN';
  const db = getDb();
  const existing = db.prepare('SELECT id FROM facilities WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Facility not found' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE facilities SET verification_status = ?, verified_at = ?, updated_at = ? WHERE id = ?').run(
    verificationStatus,
    now,
    now,
    id,
  );
  recordAuditLog(req.user!, 'FACILITY_VERIFIED', 'facility', id, { verificationStatus });
  const updated = db
    .prepare('SELECT f.*, z.name as zone_name FROM facilities f LEFT JOIN zones z ON f.zone_id = z.id WHERE f.id = ?')
    .get(id) as Record<string, unknown>;
  res.json({ facility: mapFacilityRow(updated) });
});

router.delete('/:id', requirePermission('facilities:write', 'locations:write'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT id, name FROM facilities WHERE id = ?').get(id) as { id: string; name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Facility not found' });
    return;
  }
  db.prepare('DELETE FROM facilities WHERE id = ?').run(id);
  recordAuditLog(req.user!, 'FACILITY_DELETED', 'facility', id, { name: existing.name });
  res.json({ deleted: true, id });
});

router.post('/import-csv', requirePermission('facilities:write', 'locations:write'), (req: AuthedRequest, res) => {
  const csvText = typeof req.body?.csv === 'string' ? req.body.csv : '';
  if (!csvText.trim()) {
    res.status(400).json({ error: 'CSV text is required' });
    return;
  }

  const rows = parseRfc4180Csv(csvText);
  if (rows.length === 0) {
    res.status(400).json({ error: 'No valid CSV rows found (requires header + data rows)' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT name, latitude, longitude FROM facilities').all() as Array<{
    name: string;
    latitude: number;
    longitude: number;
  }>;

  let imported = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;
  const now = new Date().toISOString();

  const ins = db.prepare(`
    INSERT INTO facilities (
      id, name, category, zone_id, address, latitude, longitude, status,
      verification_status, provenance, contact, hours, meta_json, is_simulated, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'IMPORTED_PENDING_REVIEW', 'CSV_BULK_IMPORT', ?, ?, '{}', 1, ?)
  `);

  for (const r of rows) {
    const name = r.name || '';
    const category = r.category || '';
    const lat = Number(r.latitude || r.lat);
    const lng = Number(r.longitude || r.lng || r.lon);
    if (!name || !CATEGORIES_16.includes(category as any) || Number.isNaN(lat) || Number.isNaN(lng)) {
      skippedInvalid++;
      continue;
    }

    const dup = existing.some(
      (e) => e.name.toLowerCase() === name.toLowerCase() || haversineKm(lat, lng, e.latitude, e.longitude) < 0.03,
    );
    if (dup) {
      skippedDuplicates++;
      continue;
    }

    const id = `FAC-${Date.now().toString().slice(-4)}${imported}`;
    ins.run(
      id,
      name,
      category,
      r.zone_id || r.zoneid || null,
      r.address || 'Nashik Mela Region (CSV Import)',
      lat,
      lng,
      r.status || 'operational',
      r.contact || null,
      r.hours || null,
      now,
    );
    existing.push({ name, latitude: lat, longitude: lng });
    imported++;
  }

  recordAuditLog(req.user!, 'FACILITY_CSV_IMPORT', 'facility', null, { imported, skippedDuplicates, skippedInvalid });
  res.json({ imported, skippedDuplicates, skippedInvalid, totalProcessed: rows.length });
});

router.post('/osm-sync', requirePermission('facilities:write', 'locations:write'), async (req: AuthedRequest, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  const query = `[out:json][timeout:10];(node["amenity"~"hospital|police|fire_station|drinking_water|toilets|bus_station"](19.92,73.52,20.03,73.86););out body 15;`;

  let imported = 0;
  let source = 'OSM_OVERPASS_LIVE';
  let note = 'Synchronized public OSM nodes around Nashik–Trimbakeshwar.';

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: `data=${encodeURIComponent(query)}`,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) throw new Error(`Overpass HTTP ${resp.status}`);
    const data = (await resp.json()) as { elements?: Array<any> };
    const elements = data.elements || [];

    const existing = db.prepare('SELECT name, latitude, longitude FROM facilities').all() as Array<{
      name: string;
      latitude: number;
      longitude: number;
    }>;

    const mapOsmCat = (amenity: string): string => {
      if (amenity === 'hospital') return 'hospital';
      if (amenity === 'police') return 'police_station';
      if (amenity === 'fire_station') return 'fire_station';
      if (amenity === 'drinking_water') return 'drinking_water';
      if (amenity === 'toilets') return 'public_toilet';
      return 'citilinc_bus_stop';
    };

    const ins = db.prepare(`
      INSERT INTO facilities (
        id, name, category, zone_id, address, latitude, longitude, status,
        verification_status, provenance, contact, hours, meta_json, is_simulated, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, 'operational', 'OSM_UNVERIFIED', 'OSM_OVERPASS_SYNC', NULL, NULL, ?, 0, ?)
    `);

    for (const el of elements.slice(0, 12)) {
      const name = el.tags?.name || `OSM ${el.tags?.amenity || 'Facility'} #${el.id}`;
      const lat = Number(el.lat);
      const lng = Number(el.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
      const dup = existing.some(
        (e) => e.name.toLowerCase() === name.toLowerCase() || haversineKm(lat, lng, e.latitude, e.longitude) < 0.03,
      );
      if (dup) continue;
      ins.run(
        `OSM-${el.id}`,
        name,
        mapOsmCat(el.tags?.amenity || ''),
        el.tags?.['addr:street'] || 'Nashik–Trimbakeshwar (OpenStreetMap)',
        lat,
        lng,
        JSON.stringify({ osmId: el.id, amenity: el.tags?.amenity }),
        now,
      );
      existing.push({ name, latitude: lat, longitude: lng });
      imported++;
    }
  } catch (err) {
    source = 'OSM_OVERPASS_UNAVAILABLE';
    note = err instanceof Error ? `Overpass API unreachable (${err.message}); zero fabricated entries added.` : 'Overpass unreachable.';
  }

  db.prepare('UPDATE provider_adapters SET last_sync_at = ? WHERE id = ?').run(now, 'osm_overpass');
  recordAuditLog(req.user!, 'FACILITY_OSM_SYNC', 'facility', null, { imported, source });
  res.json({ imported, source, note, syncedAt: now });
});

export default router;
