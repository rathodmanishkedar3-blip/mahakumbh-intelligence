import { Router } from 'express';
import { getDb } from '../services/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();
  const { from, to, zoneId } = req.query;

  let obsSql = `
    SELECT observed_at,
           SUM(estimated_population) as total_population,
           SUM(incoming_rate_per_hr) as total_incoming,
           SUM(outgoing_rate_per_hr) as total_outgoing,
           AVG(occupancy_pct) as avg_occupancy
    FROM population_observations
    WHERE 1=1
  `;
  const params: string[] = [];
  if (typeof zoneId === 'string' && zoneId !== 'all') {
    obsSql += ' AND zone_id = ?';
    params.push(zoneId);
  }
  if (typeof from === 'string' && from) {
    obsSql += ' AND observed_at >= ?';
    params.push(from);
  }
  if (typeof to === 'string' && to) {
    obsSql += ' AND observed_at <= ?';
    params.push(to);
  }
  obsSql += ' GROUP BY observed_at ORDER BY observed_at ASC LIMIT 48';

  const hourlyTrends = db.prepare(obsSql).all(...params) as Array<Record<string, unknown>>;

  const zones = db
    .prepare(
      `SELECT id, code, name, sector, capacity, current_population, occupancy_pct, density_per_sqm, density_status
       FROM zones ORDER BY current_population DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  const incidentByType = db
    .prepare(
      `SELECT type, COUNT(*) as count
       FROM incidents
       GROUP BY type
       ORDER BY count DESC`,
    )
    .all() as Array<{ type: string; count: number }>;

  const alertBySeverity = db
    .prepare(
      `SELECT severity, COUNT(*) as count
       FROM alerts
       GROUP BY severity`,
    )
    .all() as Array<{ severity: string; count: number }>;

  const corridors = db
    .prepare('SELECT corridor_name, flow_rate_per_min, velocity_mps, congestion_level FROM crowd_flow_observations')
    .all();

  const totalCurrent = zones.reduce((s, z) => s + Number(z.current_population), 0);

  // Simulated 7-day baseline vs forecast comparison derived from current zone capacity
  const dailyEstimates = [
    { day: 'Day -5 (Sim)', visitors: Math.round(totalCurrent * 0.62), capacityBaseline: 1825000, isSimulated: true },
    { day: 'Day -4 (Sim)', visitors: Math.round(totalCurrent * 0.68), capacityBaseline: 1825000, isSimulated: true },
    { day: 'Day -3 (Sim)', visitors: Math.round(totalCurrent * 0.74), capacityBaseline: 1825000, isSimulated: true },
    { day: 'Day -2 (Sim)', visitors: Math.round(totalCurrent * 0.83), capacityBaseline: 1825000, isSimulated: true },
    { day: 'Day -1 (Sim)', visitors: Math.round(totalCurrent * 0.91), capacityBaseline: 1825000, isSimulated: true },
    { day: 'Today (Sim)', visitors: totalCurrent, capacityBaseline: 1825000, isSimulated: true },
  ];

  res.json({
    demoMode: true,
    isSimulated: true,
    hourlyTrends: hourlyTrends.map((h) => ({
      timestamp: h.observed_at,
      totalPopulation: Number(h.total_population),
      totalIncoming: Number(h.total_incoming),
      totalOutgoing: Number(h.total_outgoing),
      avgOccupancyPct: Number(Number(h.avg_occupancy).toFixed(1)),
    })),
    dailyEstimates,
    zoneComparison: zones.map((z) => ({
      id: z.id,
      code: z.code,
      name: z.name,
      sector: z.sector,
      population: Number(z.current_population),
      capacity: Number(z.capacity),
      occupancyPct: Number(z.occupancy_pct),
      densityPerSqm: Number(z.density_per_sqm),
      densityStatus: z.density_status,
    })),
    incidentFrequency: incidentByType,
    alertSeverityBreakdown: alertBySeverity,
    movementSummary: corridors,
  });
});

router.get('/export', (req, res) => {
  const db = getDb();
  const type = typeof req.query.type === 'string' ? req.query.type : 'zones';

  let rows: Array<Record<string, unknown>> = [];
  let filename = 'mahakumbh-demo-report.csv';

  if (type === 'alerts') {
    rows = db
      .prepare(
        `SELECT id, title, category, severity, status, zone_id, location_name, responsible_department, assigned_to, created_at, is_simulated
         FROM alerts ORDER BY created_at DESC`,
      )
      .all() as Array<Record<string, unknown>>;
    filename = 'mahakumbh-simulated-alerts.csv';
  } else if (type === 'incidents') {
    rows = db
      .prepare(
        `SELECT id, title, type, severity, status, zone_id, location_name, responding_unit, assigned_officer, reported_at, is_simulated
         FROM incidents ORDER BY reported_at DESC`,
      )
      .all() as Array<Record<string, unknown>>;
    filename = 'mahakumbh-simulated-incidents.csv';
  } else {
    rows = db
      .prepare(
        `SELECT code, name, sector, capacity, current_population, occupancy_pct, density_per_sqm, density_status, incoming_rate_per_hr, outgoing_rate_per_hr, data_source, is_simulated, updated_at
         FROM zones ORDER BY code ASC`,
      )
      .all() as Array<Record<string, unknown>>;
    filename = 'mahakumbh-simulated-zones.csv';
  }

  if (rows.length === 0) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('notice\n"No records found (SIMULATED DEMO MODE)"\n');
    return;
  }

  const headers = Object.keys(rows[0]);
  const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    `# MAHAKUMBH INTELLIGENCE - DEMO MODE SIMULATED DATA EXPORT (${new Date().toISOString()})`,
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(lines.join('\n'));
});

export default router;
