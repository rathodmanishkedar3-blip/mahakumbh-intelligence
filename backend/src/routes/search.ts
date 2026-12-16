import { Router } from 'express';
import { getDb } from '../services/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const SEMANTIC_SYNONYMS: Record<string, string[]> = {
  bus: ['citilinc', 'transit', 'shuttle', 'stop'],
  medical: ['hospital', 'emergency', 'ambulance', 'trauma', 'triage'],
  doctor: ['hospital', 'emergency_medical_centre', 'medical'],
  stay: ['hotel', 'guesthouse', 'lodge', 'dharamshala'],
  sleep: ['hotel', 'guesthouse', 'lodge', 'dharamshala'],
  food: ['restaurant', 'dining', 'bhojanalaya', 'annakshetra', 'veg'],
  eat: ['restaurant', 'dining', 'bhojanalaya'],
  water: ['drinking_water', 'hydration'],
  help: ['police', 'assistance', 'lost_and_found', 'control_room'],
  missing: ['lost_and_found', 'missing_person'],
};

router.get('/', (req, res) => {
  const db = getDb();
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'all';
  const refLat = typeof req.query.lat === 'string' ? Number(req.query.lat) : 20.006;
  const refLng = typeof req.query.lng === 'string' ? Number(req.query.lng) : 73.792;

  const terms = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];
  const expandedTerms = new Set<string>(terms);
  for (const t of terms) {
    for (const [k, syns] of Object.entries(SEMANTIC_SYNONYMS)) {
      if (t.includes(k) || syns.some((s) => s.includes(t))) {
        expandedTerms.add(k);
        syns.forEach((s) => expandedTerms.add(s));
      }
    }
  }
  const matchTerms = Array.from(expandedTerms);

  const matches = (text: string) => {
    if (matchTerms.length === 0) return true;
    const lower = text.toLowerCase();
    return matchTerms.some((t) => lower.includes(t));
  };

  const results: Array<{
    id: string;
    entityType: 'facility' | 'zone' | 'landmark' | 'citilinc_stop' | 'incident';
    title: string;
    subtitle: string;
    category: string;
    status: string;
    latitude: number;
    longitude: number;
    distanceKm: number;
    verificationStatus: string;
  }> = [];

  if (typeFilter === 'all' || typeFilter === 'facility') {
    const facs = db.prepare('SELECT * FROM facilities').all() as Array<Record<string, unknown>>;
    for (const f of facs) {
      const hay = `${f.name} ${f.category} ${f.address} ${f.meta_json}`;
      if (matches(hay)) {
        const lat = Number(f.latitude);
        const lng = Number(f.longitude);
        results.push({
          id: String(f.id),
          entityType: 'facility',
          title: String(f.name),
          subtitle: String(f.address),
          category: String(f.category),
          status: String(f.status),
          latitude: lat,
          longitude: lng,
          distanceKm: Number(haversineKm(refLat, refLng, lat, lng).toFixed(2)),
          verificationStatus: String(f.verification_status),
        });
      }
    }
  }

  if (typeFilter === 'all' || typeFilter === 'zone') {
    const zones = db.prepare('SELECT * FROM zones').all() as Array<Record<string, unknown>>;
    for (const z of zones) {
      const hay = `${z.code} ${z.name} ${z.sector} ${z.description}`;
      if (matches(hay)) {
        const lat = Number(z.centroid_lat);
        const lng = Number(z.centroid_lng);
        results.push({
          id: String(z.id),
          entityType: 'zone',
          title: `${z.code} — ${z.name}`,
          subtitle: `${z.sector} • Occupancy ${z.occupancy_pct}%`,
          category: 'zone',
          status: String(z.density_status),
          latitude: lat,
          longitude: lng,
          distanceKm: Number(haversineKm(refLat, refLng, lat, lng).toFixed(2)),
          verificationStatus: 'SIMULATED_TELEMETRY',
        });
      }
    }
  }

  if (typeFilter === 'all' || typeFilter === 'citilinc_stop') {
    const stops = db.prepare('SELECT * FROM citilinc_stops').all() as Array<Record<string, unknown>>;
    for (const s of stops) {
      const hay = `${s.stop_code} ${s.name} citilinc bus`;
      if (matches(hay)) {
        const lat = Number(s.latitude);
        const lng = Number(s.longitude);
        results.push({
          id: String(s.id),
          entityType: 'citilinc_stop',
          title: `${s.stop_code} — ${s.name}`,
          subtitle: `CITILINC Transit Stop • ${s.accessibility}`,
          category: 'citilinc_bus_stop',
          status: String(s.status),
          latitude: lat,
          longitude: lng,
          distanceKm: Number(haversineKm(refLat, refLng, lat, lng).toFixed(2)),
          verificationStatus: 'DEMONSTRATION_ONLY',
        });
      }
    }
  }

  if (typeFilter === 'all' || typeFilter === 'incident') {
    const incs = db.prepare('SELECT * FROM incidents').all() as Array<Record<string, unknown>>;
    for (const i of incs) {
      const hay = `${i.id} ${i.title} ${i.location_name} ${i.type}`;
      if (matches(hay)) {
        const lat = Number(i.latitude);
        const lng = Number(i.longitude);
        results.push({
          id: String(i.id),
          entityType: 'incident',
          title: String(i.title),
          subtitle: `${i.location_name} • ${i.responding_unit}`,
          category: String(i.type),
          status: String(i.status),
          latitude: lat,
          longitude: lng,
          distanceKm: Number(haversineKm(refLat, refLng, lat, lng).toFixed(2)),
          verificationStatus: 'SIMULATED_INCIDENT',
        });
      }
    }
  }

  results.sort((a, b) => a.distanceKm - b.distanceKm);
  res.json({ results, expandedTerms: matchTerms, total: results.length });
});

export default router;
