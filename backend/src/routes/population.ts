import { Router } from 'express';
import { getDb } from '../services/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();
  const zoneId = typeof req.query.zoneId === 'string' ? req.query.zoneId : null;

  const zones = db
    .prepare(
      `SELECT id, code, name, sector, capacity, current_population, occupancy_pct,
              density_per_sqm, density_status, incoming_rate_per_hr, outgoing_rate_per_hr,
              data_source, confidence, is_simulated, updated_at
       FROM zones ORDER BY occupancy_pct DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  let trendSql = `
    SELECT observed_at, SUM(estimated_population) as total_population,
           SUM(incoming_rate_per_hr) as total_incoming,
           SUM(outgoing_rate_per_hr) as total_outgoing,
           AVG(occupancy_pct) as avg_occupancy_pct
    FROM population_observations
  `;
  const params: string[] = [];
  if (zoneId && zoneId !== 'all') {
    trendSql += ' WHERE zone_id = ?';
    params.push(zoneId);
  }
  trendSql += ' GROUP BY observed_at ORDER BY observed_at ASC LIMIT 36';

  const trends = db.prepare(trendSql).all(...params) as Array<Record<string, unknown>>;

  const totalPop = zones.reduce((s, z) => s + Number(z.current_population), 0);
  const totalCap = zones.reduce((s, z) => s + Number(z.capacity), 0);
  const totalIncoming = zones.reduce((s, z) => s + Number(z.incoming_rate_per_hr), 0);
  const totalOutgoing = zones.reduce((s, z) => s + Number(z.outgoing_rate_per_hr), 0);

  res.json({
    demoMode: true,
    isSimulated: true,
    summary: {
      totalPopulation: totalPop,
      totalCapacity: totalCap,
      overallOccupancyPct: totalCap > 0 ? Number(((totalPop / totalCap) * 100).toFixed(1)) : 0,
      netFlowPerHr: totalIncoming - totalOutgoing,
      totalIncomingPerHr: totalIncoming,
      totalOutgoingPerHr: totalOutgoing,
      lastUpdatedAt: zones[0]?.updated_at || new Date().toISOString(),
    },
    zones: zones.map((z) => ({
      id: z.id,
      code: z.code,
      name: z.name,
      sector: z.sector,
      capacity: Number(z.capacity),
      estimatedPopulation: Number(z.current_population),
      occupancyPct: Number(z.occupancy_pct),
      densityLevel: z.density_status,
      densityPerSqm: Number(z.density_per_sqm),
      incomingRatePerHr: Number(z.incoming_rate_per_hr),
      outgoingRatePerHr: Number(z.outgoing_rate_per_hr),
      dataSource: z.data_source,
      confidence: Number(z.confidence),
      isSimulated: Boolean(z.is_simulated),
      updatedAt: z.updated_at,
    })),
    trends: trends.map((t) => ({
      timestamp: t.observed_at,
      totalPopulation: Number(t.total_population),
      totalIncoming: Number(t.total_incoming),
      totalOutgoing: Number(t.total_outgoing),
      avgOccupancyPct: Number(Number(t.avg_occupancy_pct).toFixed(1)),
      isSimulated: true,
    })),
  });
});

export default router;
