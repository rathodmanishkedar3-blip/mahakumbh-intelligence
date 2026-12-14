import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { getThresholds } from '../services/simulator.js';
import { classifyDensity } from '../services/seedData.js';
import { eventBus } from '../services/eventBus.js';

const router = Router();
router.use(requireAuth);

const thresholdsSchema = z.object({
  lowMaxPct: z.number().min(10).max(65),
  moderateMaxPct: z.number().min(30).max(85),
  highMaxPct: z.number().min(50).max(98),
  criticalMinPct: z.number().min(50).max(99),
  warningSqmDensity: z.number().min(1).max(8),
  criticalSqmDensity: z.number().min(2).max(10),
});

router.get('/', (req, res) => {
  const db = getDb();
  const thresholds = getThresholds();
  const zoneId = typeof req.query.zoneId === 'string' ? req.query.zoneId : null;

  const zones = db
    .prepare(
      `SELECT id, code, name, sector, capacity, current_population, occupancy_pct,
              density_per_sqm, density_status, data_source, confidence, is_simulated, updated_at
       FROM zones ORDER BY density_per_sqm DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  let histSql = `
    SELECT d.observed_at, d.zone_id, z.name as zone_name, d.density_per_sqm, d.density_level, d.congestion_index
    FROM density_observations d
    JOIN zones z ON d.zone_id = z.id
  `;
  const params: string[] = [];
  if (zoneId && zoneId !== 'all') {
    histSql += ' WHERE d.zone_id = ?';
    params.push(zoneId);
  }
  histSql += ' ORDER BY d.observed_at DESC LIMIT 96';

  const history = db.prepare(histSql).all(...params);

  const warnings = zones
    .filter((z) => z.density_status === 'critical' || z.density_status === 'high')
    .map((z) => ({
      zoneId: z.id,
      zoneName: z.name,
      densityLevel: z.density_status,
      occupancyPct: Number(z.occupancy_pct),
      densityPerSqm: Number(z.density_per_sqm),
      message:
        z.density_status === 'critical'
          ? `SIMULATED CRITICAL CONGESTION: ${z.name} at ${z.occupancy_pct}% capacity (${z.density_per_sqm} pax/m²)`
          : `SIMULATED HIGH DENSITY WARNING: ${z.name} at ${z.occupancy_pct}% capacity (${z.density_per_sqm} pax/m²)`,
      isSimulated: true,
    }));

  res.json({
    demoMode: true,
    isSimulated: true,
    thresholds,
    warnings,
    zones: zones.map((z) => ({
      id: z.id,
      code: z.code,
      name: z.name,
      sector: z.sector,
      capacity: Number(z.capacity),
      currentPopulation: Number(z.current_population),
      occupancyPct: Number(z.occupancy_pct),
      densityPerSqm: Number(z.density_per_sqm),
      densityStatus: z.density_status,
      dataSource: z.data_source,
      confidence: Number(z.confidence),
      isSimulated: Boolean(z.is_simulated),
      updatedAt: z.updated_at,
    })),
    history,
  });
});

router.put('/thresholds', requirePermission('density:config'), (req: AuthedRequest, res) => {
  const parsed = thresholdsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid threshold configuration', details: parsed.error.flatten() });
    return;
  }

  const next = parsed.data;
  if (!(next.lowMaxPct < next.moderateMaxPct && next.moderateMaxPct <= next.criticalMinPct)) {
    res.status(400).json({
      error: 'Thresholds must be ordered: lowMaxPct < moderateMaxPct <= criticalMinPct',
    });
    return;
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO system_settings (key, value_json, updated_by, updated_at)
     VALUES ('density_thresholds', ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  ).run(JSON.stringify(next), req.user!.username, now);

  // Reclassify existing zones immediately
  const zones = db.prepare('SELECT id, occupancy_pct FROM zones').all() as Array<{
    id: string;
    occupancy_pct: number;
  }>;
  const upd = db.prepare('UPDATE zones SET density_status = ?, updated_at = ? WHERE id = ?');
  for (const z of zones) {
    upd.run(classifyDensity(z.occupancy_pct, next), now, z.id);
  }

  recordAuditLog(req.user!, 'DENSITY_THRESHOLDS_UPDATED', 'settings', 'density_thresholds', next);
  eventBus.publish({ type: 'SETTINGS_UPDATED', payload: { thresholds: next }, timestamp: now, isSimulated: true });

  res.json({ thresholds: next, updatedAt: now });
});

export default router;
