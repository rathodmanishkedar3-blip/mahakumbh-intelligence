import { getDb } from './db.js';
import { classifyDensity, DEFAULT_THRESHOLDS } from './seedData.js';
import { eventBus } from './eventBus.js';
import { DensityThresholds, SimulationConfig } from '../types/domain.js';

let timer: NodeJS.Timeout | null = null;
let tickCount = 0;

export function getThresholds(): DensityThresholds {
  const db = getDb();
  const row = db
    .prepare("SELECT value_json FROM system_settings WHERE key = 'density_thresholds'")
    .get() as { value_json: string } | undefined;
  if (!row) return DEFAULT_THRESHOLDS;
  return { ...DEFAULT_THRESHOLDS, ...(JSON.parse(row.value_json) as Partial<DensityThresholds>) };
}

export function getSimulationConfig(): SimulationConfig {
  const db = getDb();
  const row = db
    .prepare("SELECT value_json FROM system_settings WHERE key = 'simulation_config'")
    .get() as { value_json: string } | undefined;
  if (!row) {
    return { demoMode: true, enabled: true, intervalMs: 5000, autoGenerateAlerts: true };
  }
  return JSON.parse(row.value_json) as SimulationConfig;
}

export function runSimulationTick(): {
  timestamp: string;
  zonesUpdated: number;
  totalPopulation: number;
} {
  const db = getDb();
  const now = new Date().toISOString();
  const thresholds = getThresholds();
  const config = getSimulationConfig();
  tickCount += 1;

  const zones = db
    .prepare(
      `SELECT id, name, capacity, current_population, incoming_rate_per_hr, outgoing_rate_per_hr, density_per_sqm
       FROM zones`,
    )
    .all() as Array<{
    id: string;
    name: string;
    capacity: number;
    current_population: number;
    incoming_rate_per_hr: number;
    outgoing_rate_per_hr: number;
    density_per_sqm: number;
  }>;

  const updateZone = db.prepare(`
    UPDATE zones
    SET current_population = ?, occupancy_pct = ?, density_per_sqm = ?, density_status = ?,
        incoming_rate_per_hr = ?, outgoing_rate_per_hr = ?, updated_at = ?
    WHERE id = ?
  `);

  const insertPopObs = db.prepare(`
    INSERT INTO population_observations (
      zone_id, estimated_population, capacity, occupancy_pct,
      incoming_rate_per_hr, outgoing_rate_per_hr, data_source, confidence, is_simulated, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'SIMULATED_TELEMETRY', 0.86, 1, ?)
  `);

  const insertDenObs = db.prepare(`
    INSERT INTO density_observations (
      zone_id, density_per_sqm, density_level, congestion_index,
      data_source, confidence, is_simulated, observed_at
    ) VALUES (?, ?, ?, ?, 'SIMULATED_TELEMETRY', 0.85, 1, ?)
  `);

  let totalPopulation = 0;

  for (const z of zones) {
    // Gentle realistic simulated fluctuation bounded around current state
    const swing = (Math.random() - 0.48) * 0.025;
    const minPop = Math.round(z.capacity * 0.25);
    const maxPop = Math.round(z.capacity * 0.985);
    const nextPop = Math.max(minPop, Math.min(maxPop, Math.round(z.current_population * (1 + swing))));
    const occPct = Number(((nextPop / z.capacity) * 100).toFixed(1));
    const densityLevel = classifyDensity(occPct, thresholds);
    const nextSqm = Number(Math.max(0.8, Math.min(6.4, (occPct / 100) * 5.8)).toFixed(2));
    const nextIn = Math.max(2000, Math.round(z.incoming_rate_per_hr * (0.94 + Math.random() * 0.12)));
    const nextOut = Math.max(2000, Math.round(z.outgoing_rate_per_hr * (0.94 + Math.random() * 0.12)));

    updateZone.run(nextPop, occPct, nextSqm, densityLevel, nextIn, nextOut, now, z.id);
    totalPopulation += nextPop;

    // Record historical observation every 4th tick (~20s) to keep history growing smoothly
    if (tickCount % 4 === 0) {
      insertPopObs.run(z.id, nextPop, z.capacity, occPct, nextIn, nextOut, now);
      insertDenObs.run(z.id, nextSqm, densityLevel, Number(Math.min(100, occPct * 0.96).toFixed(1)), now);
    }
  }

  // Update crowd flow corridors slightly
  const corridors = db
    .prepare('SELECT id, flow_rate_per_min, velocity_mps FROM crowd_flow_observations')
    .all() as Array<{ id: number; flow_rate_per_min: number; velocity_mps: number }>;
  const updateFlow = db.prepare(
    'UPDATE crowd_flow_observations SET flow_rate_per_min = ?, velocity_mps = ?, congestion_level = ?, observed_at = ? WHERE id = ?',
  );
  for (const c of corridors) {
    const nextRate = Math.max(120, Math.min(820, Math.round(c.flow_rate_per_min * (0.95 + Math.random() * 0.1))));
    const nextVel = Number(Math.max(0.35, Math.min(1.45, 1.45 - (nextRate / 850) * 1.0)).toFixed(2));
    const level =
      nextRate > 560 ? 'bottleneck' : nextRate > 420 ? 'heavy' : nextRate > 280 ? 'moderate' : 'free';
    updateFlow.run(nextRate, nextVel, level, now, c.id);
  }

  // Keep observation tables capped cleanly for long-running prototype
  if (tickCount % 20 === 0) {
    db.exec(`
      DELETE FROM population_observations
      WHERE id NOT IN (SELECT id FROM population_observations ORDER BY id DESC LIMIT 400);
      DELETE FROM density_observations
      WHERE id NOT IN (SELECT id FROM density_observations ORDER BY id DESC LIMIT 400);
    `);
  }

  // Occasional simulated operational alert if enabled and active count < 8
  if (config.autoGenerateAlerts && tickCount % 12 === 0) {
    const activeCount = (
      db.prepare("SELECT COUNT(*) as c FROM alerts WHERE status != 'resolved'").get() as { c: number }
    ).c;
    if (activeCount < 7) {
      const sampleZone = zones[Math.floor(Math.random() * zones.length)];
      if (sampleZone) {
        const alertId = `ALT-${Date.now().toString().slice(-5)}`;
        db.prepare(`
          INSERT INTO alerts (
            id, title, description, category, severity, status, zone_id, location_name,
            latitude, longitude, responsible_department, is_simulated, created_at, updated_at
          ) VALUES (?, ?, ?, 'operational_warning', 'medium', 'active', ?, ?, 20.005, 73.798, 'Integrated Command & Control Centre', 1, ?, ?)
        `).run(
          alertId,
          `[SIMULATED] Dynamic Crowd Flow Advisory — ${sampleZone.name}`,
          `Automated demonstration telemetry noticed simulated inflow variance in ${sampleZone.name}. Field marshals advised to verify gate signage.`,
          sampleZone.id,
          `${sampleZone.name} Perimeter (Demo)`,
          now,
          now,
        );
        eventBus.publish({
          type: 'ALERT_CREATED',
          payload: { id: alertId, zoneId: sampleZone.id, isSimulated: true },
          timestamp: now,
          isSimulated: true,
        });
      }
    }
  }

  eventBus.publish({
    type: 'SIMULATION_TICK',
    payload: {
      zonesUpdated: zones.length,
      totalPopulation,
      tickCount,
      dataSource: 'SIMULATED_TELEMETRY',
    },
    timestamp: now,
    isSimulated: true,
  });

  return { timestamp: now, zonesUpdated: zones.length, totalPopulation };
}

export function startSimulator(): void {
  stopSimulator();
  const cfg = getSimulationConfig();
  if (!cfg.enabled) return;

  const interval = Math.max(2000, Math.min(60000, cfg.intervalMs || 5000));
  timer = setInterval(() => {
    try {
      const currentCfg = getSimulationConfig();
      if (currentCfg.enabled) {
        runSimulationTick();
      }
    } catch (err) {
      console.error('[Simulator Error]', err);
    }
  }, interval);
}

export function stopSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
