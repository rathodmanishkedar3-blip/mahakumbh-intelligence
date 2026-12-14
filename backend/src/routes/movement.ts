import { Router } from 'express';
import { getDb } from '../services/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', (_req, res) => {
  const db = getDb();

  const corridors = db
    .prepare(
      `SELECT c.*, fz.name as from_zone_name, tz.name as to_zone_name
       FROM crowd_flow_observations c
       LEFT JOIN zones fz ON c.from_zone_id = fz.id
       LEFT JOIN zones tz ON c.to_zone_id = tz.id
       ORDER BY c.flow_rate_per_min DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  const zones = db
    .prepare(
      `SELECT id, code, name, sector, incoming_rate_per_hr, outgoing_rate_per_hr, occupancy_pct, density_status, updated_at
       FROM zones ORDER BY incoming_rate_per_hr DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  const totalFlowPerMin = corridors.reduce((s, c) => s + Number(c.flow_rate_per_min), 0);
  const avgVelocity =
    corridors.length > 0
      ? Number((corridors.reduce((s, c) => s + Number(c.velocity_mps), 0) / corridors.length).toFixed(2))
      : 0;
  const bottlenecks = corridors.filter((c) => c.congestion_level === 'bottleneck').length;

  res.json({
    demoMode: true,
    isSimulated: true,
    summary: {
      totalFlowPerMin,
      avgVelocityMps: avgVelocity,
      bottleneckCorridors: bottlenecks,
      monitoredCorridors: corridors.length,
    },
    corridors: corridors.map((c) => ({
      id: c.id,
      corridorId: c.corridor_id,
      corridorName: c.corridor_name,
      fromZoneId: c.from_zone_id,
      fromZoneName: c.from_zone_name,
      toZoneId: c.to_zone_id,
      toZoneName: c.to_zone_name,
      flowRatePerMin: Number(c.flow_rate_per_min),
      velocityMps: Number(c.velocity_mps),
      congestionLevel: c.congestion_level,
      isSimulated: Boolean(c.is_simulated),
      observedAt: c.observed_at,
    })),
    zoneFlows: zones.map((z) => ({
      zoneId: z.id,
      code: z.code,
      name: z.name,
      sector: z.sector,
      incomingRatePerHr: Number(z.incoming_rate_per_hr),
      outgoingRatePerHr: Number(z.outgoing_rate_per_hr),
      netRatePerHr: Number(z.incoming_rate_per_hr) - Number(z.outgoing_rate_per_hr),
      occupancyPct: Number(z.occupancy_pct),
      densityStatus: z.density_status,
      updatedAt: z.updated_at,
    })),
  });
});

export default router;
