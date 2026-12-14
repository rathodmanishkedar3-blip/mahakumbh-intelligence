import { Request, Response, NextFunction } from 'express';
import { getDb } from '../services/db.js';
import { verifyToken } from '../utils/crypto.js';
import { AuthUser, RoleId } from '../types/domain.js';

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function loadUserById(userId: string): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.email, u.role_id, u.department, u.assigned_zone_id, u.status,
              r.name as role_name, r.permissions_json
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.id = ?`,
    )
    .get(userId) as
    | {
        id: string;
        username: string;
        full_name: string;
        email: string;
        role_id: RoleId;
        department: string;
        assigned_zone_id: string | null;
        status: 'active' | 'suspended';
        role_name: string;
        permissions_json: string;
      }
    | undefined;

  if (!row || row.status !== 'active') return null;

  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    roleId: row.role_id,
    roleName: row.role_name,
    permissions: JSON.parse(row.permissions_json) as string[],
    department: row.department,
    assignedZoneId: row.assigned_zone_id,
    status: row.status,
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }

  const user = loadUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'User account inactive or not found' });
    return;
  }

  req.user = user;
  next();
}

export function requirePermission(...required: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const perms = req.user.permissions;
    if (perms.includes('*') || required.some((p) => perms.includes(p))) {
      next();
      return;
    }

    res.status(403).json({
      error: `Insufficient permissions for role "${req.user.roleName}"`,
      required,
    });
  };
}

export function recordAuditLog(
  actor: AuthUser | { id: string; username: string; roleId: string },
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
): void {
  const db = getDb();
  const role = 'roleId' in actor ? actor.roleId : 'unknown';
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_username, actor_role, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    actor.id,
    actor.username,
    role,
    action,
    entityType,
    entityId,
    JSON.stringify(details),
    new Date().toISOString(),
  );
}
