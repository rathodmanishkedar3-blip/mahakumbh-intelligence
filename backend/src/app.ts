import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { getDb } from './services/db.js';
import { ensureSeeded } from './services/seedData.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import zonesRoutes from './routes/zones.js';
import locationsRoutes from './routes/locations.js';
import gisRoutes from './routes/gis.js';
import populationRoutes from './routes/population.js';
import densityRoutes from './routes/density.js';
import movementRoutes from './routes/movement.js';
import alertsRoutes from './routes/alerts.js';
import incidentsRoutes from './routes/incidents.js';
import analyticsRoutes from './routes/analytics.js';
import usersRoutes from './routes/users.js';
import settingsRoutes from './routes/settings.js';
import facilitiesRoutes from './routes/facilities.js';
import transportRoutes from './routes/transport.js';
import citizenReportsRoutes from './routes/citizenReports.js';
import searchRoutes from './routes/search.js';
import documentsRoutes from './routes/documents.js';
import presentationRoutes from './routes/presentation.js';

export function createApp() {
  getDb();
  ensureSeeded(false);

  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin:
        env.frontendOrigin === '*'
          ? true
          : [env.frontendOrigin, 'http://localhost:3000', 'http://127.0.0.1:3000'],
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'mahakumbh-intelligence-backend',
      demoMode: env.demoMode,
      dbDriver: env.dbDriver,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/zones', zonesRoutes);
  app.use('/api/locations', locationsRoutes);
  app.use('/api/gis', gisRoutes);
  app.use('/api/population', populationRoutes);
  app.use('/api/density', densityRoutes);
  app.use('/api/movement', movementRoutes);
  app.use('/api/alerts', alertsRoutes);
  app.use('/api/incidents', incidentsRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/facilities', facilitiesRoutes);
  app.use('/api/transport', transportRoutes);
  app.use('/api/citizen-reports', citizenReportsRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/documents', documentsRoutes);
  app.use('/api/presentation', presentationRoutes);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
