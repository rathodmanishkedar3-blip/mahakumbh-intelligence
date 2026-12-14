import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
  jwtSecret: process.env.JWT_SECRET || 'demo-mahakumbh-2027-local-prototype-key',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
  dbDriver: (process.env.DB_DRIVER || 'sqlite') as 'sqlite' | 'postgres',
  sqlitePath: path.resolve(process.cwd(), process.env.SQLITE_PATH || './data/mahakumbh_demo.sqlite'),
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  demoMode: process.env.DEMO_MODE !== 'false',
  simulationEnabled: process.env.SIMULATION_ENABLED !== 'false',
  simulationIntervalMs: Number(process.env.SIMULATION_INTERVAL_MS || 5000),
  geoDataDir: path.resolve(process.cwd(), '../geo-data'),
};
