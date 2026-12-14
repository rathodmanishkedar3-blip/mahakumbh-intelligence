import { Router } from 'express';
import { getDb } from '../services/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/overview', (_req, res) => {
  const db = getDb();

  const zones = db
    .prepare(
      `SELECT id, code, name, sector, capacity, current_population, occupancy_pct,
              density_per_sqm, density_status, incoming_rate_per_hr, outgoing_rate_per_hr,
              responsible_department, data_source, confidence, is_simulated, updated_at
       FROM zones ORDER BY occupancy_pct DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  const totalEstimatedVisitors = zones.reduce(
    (sum, z) => sum + Number(z.current_population || 0),
    0,
  );
  const totalCapacity = zones.reduce((sum, z) => sum + Number(z.capacity || 0), 0);

  const lowZones = zones.filter((z) => z.density_status === 'low').length;
  const moderateZones = zones.filter((z) => z.density_status === 'moderate').length;
  const highZones = zones.filter((z) => z.density_status === 'high').length;
  const criticalZones = zones.filter((z) => z.density_status === 'critical').length;

  const activeAlerts = (
    db.prepare("SELECT COUNT(*) as c FROM alerts WHERE status != 'resolved'").get() as { c: number }
  ).c;
  const activeIncidents = (
    db.prepare("SELECT COUNT(*) as c FROM incidents WHERE status != 'closed'").get() as { c: number }
  ).c;

  const medicalStats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'operational' THEN 1 ELSE 0 END) as operational
       FROM locations WHERE category IN ('hospital', 'medical_camp')`,
    )
    .get() as { total: number; operational: number };

  const securityStats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'operational' THEN 1 ELSE 0 END) as operational
       FROM locations WHERE category IN ('police_station', 'fire_station', 'control_room')`,
    )
    .get() as { total: number; operational: number };

  const utilityStats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'operational' THEN 1 ELSE 0 END) as operational
       FROM locations WHERE category IN ('drinking_water', 'toilet')`,
    )
    .get() as { total: number; operational: number };

  const surgeForecasts = zones
    .map((z) => {
      const pop = Number(z.current_population || 0);
      const cap = Number(z.capacity || 1);
      const net = Number(z.incoming_rate_per_hr || 0) - Number(z.outgoing_rate_per_hr || 0);
      const remaining = Math.max(0, cap - pop);
      const hoursToFull = net > 0 ? Number((remaining / net).toFixed(2)) : null;
      return {
        zoneId: z.id,
        code: z.code,
        name: z.name,
        netInflowPerHr: net,
        hoursToFull,
        occupancyPct: Number(z.occupancy_pct),
      };
    })
    .filter((f) => f.hoursToFull !== null && f.hoursToFull <= 8)
    .sort((a, b) => (a.hoursToFull ?? 99) - (b.hoursToFull ?? 99))
    .slice(0, 4);

  const trendRows = db
    .prepare(
      `SELECT observed_at, SUM(estimated_population) as total_pop,
              AVG(occupancy_pct) as avg_occupancy
       FROM population_observations
       GROUP BY observed_at
       ORDER BY observed_at ASC
       LIMIT 24`,
    )
    .all() as Array<{ observed_at: string; total_pop: number; avg_occupancy: number }>;

  const recentIncidents = db
    .prepare(
      `SELECT i.*, z.name as zone_name
       FROM incidents i
       LEFT JOIN zones z ON i.zone_id = z.id
       ORDER BY i.reported_at DESC
       LIMIT 6`,
    )
    .all();

  const recentAlerts = db
    .prepare(
      `SELECT a.*, z.name as zone_name
       FROM alerts a
       LEFT JOIN zones z ON a.zone_id = z.id
       ORDER BY a.created_at DESC
       LIMIT 6`,
    )
    .all();

  const recentAudit = db
    .prepare(
      `SELECT id, actor_username, actor_role, action, entity_type, entity_id, created_at
       FROM audit_logs
       ORDER BY id DESC
       LIMIT 10`,
    )
    .all();

  res.json({
    demoMode: true,
    isSimulated: true,
    generatedAt: new Date().toISOString(),
    kpis: {
      estimatedVisitors: totalEstimatedVisitors,
      totalCapacity,
      overallOccupancyPct: totalCapacity > 0 ? Number(((totalEstimatedVisitors / totalCapacity) * 100).toFixed(1)) : 0,
      totalZones: zones.length,
      lowDensityZones: lowZones,
      moderateDensityZones: moderateZones,
      highDensityZones: highZones,
      criticalDensityZones: criticalZones,
      activeIncidents,
      activeAlerts,
      medicalFacilitiesTotal: medicalStats.total || 0,
      medicalFacilitiesAvailable: medicalStats.operational || 0,
    },
    densityDistribution: [
      { level: 'low', label: 'Low (<50%)', count: lowZones, color: '#22c55e' },
      { level: 'moderate', label: 'Moderate (50-75%)', count: moderateZones, color: '#eab308' },
      { level: 'high', label: 'High (75-90%)', count: highZones, color: '#f97316' },
      { level: 'critical', label: 'Critical (>90%)', count: criticalZones, color: '#ef4444' },
    ],
    populationTrend: trendRows.map((r) => ({
      timestamp: r.observed_at,
      totalPopulation: Number(r.total_pop),
      avgOccupancyPct: Number(Number(r.avg_occupancy).toFixed(1)),
      isSimulated: true,
    })),
    zones,
    recentIncidents,
    recentAlerts,
    activityFeed: recentAudit,
    eventInfo: {
      eventName: 'Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027',
      operationalStatus: 'NATIONAL / STATE ICCC COMMAND DRILL (DEMO)',
      dataClassification: 'SIMULATED DEMONSTRATION DATA',
      nextKeyBathingWindow: 'Shahi Snan Readiness Window (Simulation Mode)',
    },
    readinessMatrix: {
      securityOperational: securityStats.operational || 0,
      securityTotal: securityStats.total || 0,
      medicalOperational: medicalStats.operational || 0,
      medicalTotal: medicalStats.total || 0,
      utilityOperational: utilityStats.operational || 0,
      utilityTotal: utilityStats.total || 0,
      surgeForecasts,
    },
  });
});

export default router;
