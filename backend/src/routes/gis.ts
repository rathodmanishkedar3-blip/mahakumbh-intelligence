import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { getDb } from '../services/db.js';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/layers', (_req, res) => {
  const db = getDb();

  const zones = db.prepare('SELECT * FROM zones ORDER BY code ASC').all() as Array<Record<string, unknown>>;
  const locations = db
    .prepare('SELECT l.*, z.name as zone_name FROM locations l LEFT JOIN zones z ON l.zone_id = z.id')
    .all() as Array<Record<string, unknown>>;
  const incidents = db
    .prepare("SELECT i.*, z.name as zone_name FROM incidents i LEFT JOIN zones z ON i.zone_id = z.id WHERE i.status != 'closed'")
    .all() as Array<Record<string, unknown>>;
  const corridors = db
    .prepare('SELECT * FROM crowd_flow_observations ORDER BY flow_rate_per_min DESC')
    .all() as Array<Record<string, unknown>>;

  const roadsPath = path.join(env.geoDataDir, 'roads_bridges.geojson');
  const roadsGeojson = fs.existsSync(roadsPath)
    ? JSON.parse(fs.readFileSync(roadsPath, 'utf8'))
    : { type: 'FeatureCollection', features: [] };

  const zonesGeojson = {
    type: 'FeatureCollection',
    features: zones.map((z) => ({
      type: 'Feature',
      id: z.id,
      properties: {
        id: z.id,
        code: z.code,
        name: z.name,
        sector: z.sector,
        capacity: Number(z.capacity),
        currentPopulation: Number(z.current_population),
        occupancyPct: Number(z.occupancy_pct),
        densityPerSqm: Number(z.density_per_sqm),
        densityStatus: z.density_status,
        incomingRatePerHr: Number(z.incoming_rate_per_hr),
        outgoingRatePerHr: Number(z.outgoing_rate_per_hr),
        responsibleDepartment: z.responsible_department,
        dataSource: z.data_source,
        confidence: Number(z.confidence),
        isSimulated: true,
        verificationStatus: 'DEMONSTRATION_ONLY',
      },
      geometry: JSON.parse(String(z.boundary_geojson)),
    })),
  };

  // Generate weighted heatmap points across zones (centroids + distributed jitter points)
  const heatmapFeatures: Array<unknown> = [];
  for (const z of zones) {
    const lat = Number(z.centroid_lat);
    const lng = Number(z.centroid_lng);
    const weight = Math.max(0.15, Math.min(1.0, Number(z.occupancy_pct) / 100));
    heatmapFeatures.push({
      type: 'Feature',
      properties: { zoneId: z.id, weight, population: Number(z.current_population), isSimulated: true },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    });
    // Sub-cluster points inside polygon perimeter for smoother visual density heatmap
    const offsets = [
      [0.0028, 0.002],
      [-0.0026, 0.0018],
      [0.0022, -0.0022],
      [-0.0024, -0.002],
    ];
    for (const [dlng, dlat] of offsets) {
      heatmapFeatures.push({
        type: 'Feature',
        properties: { zoneId: z.id, weight: Number((weight * 0.78).toFixed(2)), isSimulated: true },
        geometry: { type: 'Point', coordinates: [lng + dlng, lat + dlat] },
      });
    }
  }

  const locationsGeojson = {
    type: 'FeatureCollection',
    features: locations.map((l) => ({
      type: 'Feature',
      id: l.id,
      properties: {
        id: l.id,
        name: l.name,
        category: l.category,
        zoneId: l.zone_id,
        zoneName: l.zone_name,
        address: l.address,
        status: l.status,
        contactInfo: l.contact_info,
        capacity: l.capacity !== null ? Number(l.capacity) : null,
        verificationStatus: l.verification_status,
        isSimulated: true,
      },
      geometry: {
        type: 'Point',
        coordinates: [Number(l.longitude), Number(l.latitude)],
      },
    })),
  };

  const gatesGeojson = {
    type: 'FeatureCollection',
    features: locationsGeojson.features.filter((f) => f.properties.category === 'gate'),
  };

  const incidentsGeojson = {
    type: 'FeatureCollection',
    features: incidents.map((i) => ({
      type: 'Feature',
      id: i.id,
      properties: {
        id: i.id,
        title: i.title,
        type: i.type,
        severity: i.severity,
        status: i.status,
        zoneId: i.zone_id,
        zoneName: i.zone_name,
        locationName: i.location_name,
        respondingUnit: i.responding_unit,
        reportedAt: i.reported_at,
        isSimulated: true,
      },
      geometry: {
        type: 'Point',
        coordinates: [Number(i.longitude), Number(i.latitude)],
      },
    })),
  };

  // Crowd movement flow lines connecting zone centroids
  const zoneCentroidMap = new Map(
    zones.map((z) => [String(z.id), [Number(z.centroid_lng), Number(z.centroid_lat)] as [number, number]]),
  );

  const movementFeatures = corridors
    .map((c) => {
      const from = zoneCentroidMap.get(String(c.from_zone_id));
      const to = zoneCentroidMap.get(String(c.to_zone_id));
      if (!from || !to) return null;
      return {
        type: 'Feature',
        properties: {
          corridorId: c.corridor_id,
          corridorName: c.corridor_name,
          flowRatePerMin: Number(c.flow_rate_per_min),
          velocityMps: Number(c.velocity_mps),
          congestionLevel: c.congestion_level,
          isSimulated: true,
        },
        geometry: {
          type: 'LineString',
          coordinates: [from, to],
        },
      };
    })
    .filter(Boolean);

  res.json({
    demoMode: true,
    isSimulated: true,
    disclaimer: 'All boundaries, coordinates, and crowd readings are simulated demonstration data.',
    layers: {
      zones: zonesGeojson,
      heatmap: { type: 'FeatureCollection', features: heatmapFeatures },
      locations: locationsGeojson,
      gates: gatesGeojson,
      incidents: incidentsGeojson,
      roadsAndBridges: roadsGeojson,
      crowdMovement: { type: 'FeatureCollection', features: movementFeatures },
    },
  });
});

export default router;
