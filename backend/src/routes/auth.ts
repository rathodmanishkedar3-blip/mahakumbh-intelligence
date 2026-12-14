import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { signToken, verifyPassword } from '../utils/crypto.js';
import { AuthedRequest, loadUserById, recordAuditLog, requireAuth } from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(2).max(64),
  password: z.string().min(4).max(128),
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials payload', details: parsed.error.flatten() });
    return;
  }

  const { username, password } = parsed.data;
  const db = getDb();
  const row = db
    .prepare('SELECT id, username, password_hash, role_id, status FROM users WHERE username = ?')
    .get(username) as
    | { id: string; username: string; password_hash: string; role_id: string; status: string }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  if (row.status !== 'active') {
    res.status(403).json({ error: 'Account is suspended. Contact Super Administrator.' });
    return;
  }

  const user = loadUserById(row.id);
  if (!user) {
    res.status(401).json({ error: 'User profile could not be loaded' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);

  const token = signToken({
    sub: user.id,
    username: user.username,
    roleId: user.roleId,
  });

  recordAuditLog(user, 'USER_LOGIN', 'user', user.id, { role: user.roleId });

  res.json({
    token,
    user,
    demoMode: true,
  });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user, demoMode: true });
});

router.post('/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.user) {
    recordAuditLog(req.user, 'USER_LOGOUT', 'user', req.user.id);
  }
  res.json({ ok: true });
});

export default router;
