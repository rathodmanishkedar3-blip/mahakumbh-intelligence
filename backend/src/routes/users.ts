import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../services/db.js';
import { AuthedRequest, recordAuditLog, requireAuth, requirePermission } from '../middleware/auth.js';
import { hashPassword } from '../utils/crypto.js';

const router = Router();
router.use(requireAuth);

const ALL_ROLES = [
  'super_admin',
  'command_admin',
  'zone_officer',
  'emergency_operator',
  'infrastructure_admin',
  'transport_admin',
  'medical_admin',
  'accommodation_admin',
  'security_admin',
  'observer',
] as const;

const createUserSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9_]+$/),
  fullName: z.string().min(3).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  roleId: z.enum(ALL_ROLES),
  department: z.string().min(2).max(120),
  assignedZoneId: z.string().nullable().optional(),
});

const updateUserSchema = z.object({
  roleId: z.enum(ALL_ROLES).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  department: z.string().min(2).max(120).optional(),
  assignedZoneId: z.string().nullable().optional(),
});

router.get('/roles', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT id, name, description, permissions_json FROM roles').all() as Array<{
    id: string;
    name: string;
    description: string;
    permissions_json: string;
  }>;
  res.json({
    roles: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: JSON.parse(r.permissions_json),
    })),
  });
});

router.get('/', requirePermission('*', 'audit:read'), (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.email, u.role_id, r.name as role_name,
              u.department, u.assigned_zone_id, u.status, u.last_login_at, u.created_at
       FROM users u
       JOIN roles r ON u.role_id = r.id
       ORDER BY u.created_at ASC`,
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    users: rows.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      roleId: u.role_id,
      roleName: u.role_name,
      department: u.department,
      assignedZoneId: u.assigned_zone_id,
      status: u.status,
      lastLoginAt: u.last_login_at,
      createdAt: u.created_at,
    })),
  });
});

router.post('/', requirePermission('*'), (req: AuthedRequest, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(d.username, d.email);
  if (existing) {
    res.status(409).json({ error: 'Username or email already exists' });
    return;
  }

  const id = `USR-${Date.now().toString().slice(-4)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, username, full_name, email, password_hash, role_id, department, assigned_zone_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `).run(
    id,
    d.username,
    d.fullName,
    d.email,
    hashPassword(d.password),
    d.roleId,
    d.department,
    d.assignedZoneId ?? null,
    now,
  );

  recordAuditLog(req.user!, 'USER_CREATED', 'user', id, { username: d.username, roleId: d.roleId });

  const created = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.email, u.role_id, r.name as role_name,
              u.department, u.assigned_zone_id, u.status, u.created_at
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`,
    )
    .get(id);
  res.status(201).json({ user: created });
});

router.patch('/:id', requirePermission('*'), (req: AuthedRequest, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
    | Record<string, string | number | null>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const d = parsed.data;
  db.prepare(
    'UPDATE users SET role_id = ?, status = ?, department = ?, assigned_zone_id = ? WHERE id = ?',
  ).run(
    d.roleId ?? existing.role_id,
    d.status ?? existing.status,
    d.department ?? existing.department,
    d.assignedZoneId !== undefined ? d.assignedZoneId : existing.assigned_zone_id,
    id,
  );

  recordAuditLog(req.user!, 'USER_UPDATED', 'user', id, d);
  res.json({ ok: true });
});

router.get('/audit-logs', requirePermission('*', 'audit:read'), (_req, res) => {
  const db = getDb();
  const logs = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
    .all() as Array<Record<string, unknown>>;

  res.json({
    logs: logs.map((l) => ({
      id: l.id,
      actorId: l.actor_id,
      actorUsername: l.actor_username,
      actorRole: l.actor_role,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id,
      details: JSON.parse(String(l.details_json || '{}')),
      createdAt: l.created_at,
    })),
  });
});

export default router;
