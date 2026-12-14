import { getDb } from '../services/db.js';
import { ensureSeeded } from '../services/seedData.js';

getDb();
ensureSeeded(true);
console.log('[Seed] MAHAKUMBH INTELLIGENCE demonstration database re-seeded successfully.');
