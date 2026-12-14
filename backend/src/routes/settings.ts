import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { getSimulationConfig, getThresholds, runSimulationTick, startSimulator, stopSimulator } from '../services/simulator.js';
import { eventBus } from '../services/eventBus.js';
import { env } from '../config/env.js';

const router = Router();
router.use(requireAuth);

const simSchema = z.object({
  enabled: z.boolean(),
  intervalMs: z.number().int().min(2000).max(60000),
  autoGenerateAlerts: z.boolean(),
});

router.get('/', (_req, res) => {
  const db = getDb();
  const connectorsRow = db
    .prepare("SELECT value_json FROM system_settings WHERE key = 'data_connectors'")
    .get() as { value_json: string } | undefined;

  res.json({
    demoMode: env.demoMode,
    dbDriver: env.dbDriver,
    eventBusTransport: eventBus.transportMode,
    thresholds: getThresholds(),
    simulationConfig: getSimulationConfig(),
    dataConnectors: connectorsRow ? JSON.parse(connectorsRow.value_json) : {},
  });
});

router.put('/simulation', requirePermission('*', 'density:config'), (req: AuthedRequest, res) => {
  const parsed = simSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid simulation configuration', details: parsed.error.flatten() });
    return;
  }

  const next = { demoMode: true, ...parsed.data };
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO system_settings (key, value_json, updated_by, updated_at)
     VALUES ('simulation_config', ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  ).run(JSON.stringify(next), req.user!.username, now);

  if (next.enabled) {
    startSimulator();
  } else {
    stopSimulator();
  }

  recordAuditLog(req.user!, 'SIMULATION_CONFIG_UPDATED', 'settings', 'simulation_config', next);
  eventBus.publish({ type: 'SETTINGS_UPDATED', payload: { simulationConfig: next }, timestamp: now, isSimulated: true });

  res.json({ simulationConfig: next });
});

router.post('/simulation/tick', requirePermission('*', 'density:config', 'alerts:write'), (req: AuthedRequest, res) => {
  const result = runSimulationTick();
  recordAuditLog(req.user!, 'SIMULATION_MANUAL_TICK', 'system', 'simulator', result);
  res.json({ ok: true, ...result });
});

export default router;
