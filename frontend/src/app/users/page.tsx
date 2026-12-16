'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { TablePagination } from '@/components/ui/Badges';
import { RoleId } from '@/types';

interface RoleInfo {
  id: RoleId;
  name: string;
  description: string;
  permissions: string[];
}

interface UserRow {
  id: string;
  username: string;
  fullName: string;
  email: string;
  roleId: RoleId;
  roleName: string;
  department: string;
  assignedZoneId: string | null;
  status: 'active' | 'suspended';
  lastLoginAt: string | null;
}

interface AuditRow {
  id: number;
  actorUsername: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

export default function UsersPage() {
  const { hasPermission } = useCommand();
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const auditPageSize = 10;

  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    username: '',
    fullName: '',
    email: '',
    password: '',
    roleId: 'zone_officer' as RoleId,
    department: 'Sector Operations',
  });

  const isSuperAdmin = hasPermission('*');
  const canReadAdmin = hasPermission('*', 'audit:read');

  const load = useCallback(async () => {
    const rolesRes = await apiFetch<{ roles: RoleInfo[] }>('/users/roles');
    setRoles(rolesRes.roles);

    if (canReadAdmin) {
      const [uRes, aRes] = await Promise.all([
        apiFetch<{ users: UserRow[] }>('/users'),
        apiFetch<{ logs: AuditRow[] }>('/users/audit-logs'),
      ]);
      setUsers(uRes.users);
      setAuditLogs(aRes.logs);
    }
  }, [canReadAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter(
      (l) =>
        !q ||
        l.action.toLowerCase().includes(q) ||
        l.actorUsername.toLowerCase().includes(q) ||
        l.entityType.toLowerCase().includes(q),
    );
  }, [auditLogs, auditSearch]);

  const auditTotalPages = Math.max(1, Math.ceil(filteredAudit.length / auditPageSize));
  const pagedAudit = filteredAudit.slice(
    (auditPage - 1) * auditPageSize,
    auditPage * auditPageSize,
  );

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      setForm({
        username: '',
        fullName: '',
        email: '',
        password: '',
        roleId: 'zone_officer',
        department: 'Sector Operations',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const toggleStatus = async (u: UserRow) => {
    const next = u.status === 'active' ? 'suspended' : 'active';
    await apiFetch(`/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mono-border pb-4">
        <div>
          <h1 className="text-base font-semibold text-mono-white">User Management & RBAC</h1>
          <p className="mt-0.5 text-xs text-mono-grey">
            Role-based access control matrix, scrypt-hashed operator accounts, and administrative audit logs.
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded bg-mono-white px-3 text-xs font-semibold text-mono-black hover:bg-mono-light"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Operator
          </button>
        )}
      </div>

      {/* RBAC Matrix */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        {roles.map((r) => (
          <div key={r.id} className="enterprise-card rounded-md p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-mono-white">
              <ShieldCheck className="h-3.5 w-3.5 text-mono-grey" />
              {r.name}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-mono-grey">{r.description}</p>
            <div className="mt-2 font-mono text-[10px] text-mono-muted">
              {r.permissions.includes('*') ? 'All Permissions (*)' : `${r.permissions.length} scoped permissions`}
            </div>
          </div>
        ))}
      </div>

      {/* Firebase Google Auth & Enterprise Identity Readiness */}
      <div className="enterprise-card flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5 text-xs">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            Identity Provider · Firebase Auth + 7-Role Domain RBAC Ready
          </div>
          <p className="mt-0.5 text-mono-grey">
            Supports immediate direct access for demonstration testing alongside role-scoped Google SSO binding (Infrastructure, Transport, Medical, Accommodation, Security & Super Admin).
          </p>
        </div>
        <span className="rounded border border-mono-border bg-mono-surface px-2.5 py-1 font-mono text-[10px] text-mono-white">
          {roles.length} Active Role Policies
        </span>
      </div>

      {!canReadAdmin ? (
        <div className="enterprise-card rounded-md p-5 text-xs text-mono-grey">
          Your current role does not have administrative privileges to inspect operator accounts or system audit logs.
        </div>
      ) : (
        <>
          {/* Operator Directory */}
          <div className="enterprise-card overflow-hidden rounded-md">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-mono-white">
                Operator Directory
              </span>
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-mono-muted" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search operators..."
                  className="h-7 w-full rounded border border-mono-border bg-mono-black pl-8 pr-2.5 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
                  <tr>
                    <th className="px-4 py-2.5">Operator</th>
                    <th className="px-4 py-2.5">Username</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">Department</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Last Login</th>
                    {isSuperAdmin && <th className="px-4 py-2.5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-mono-border/60">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-mono-elevated/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-mono-white">{u.fullName}</div>
                        <div className="text-[11px] text-mono-muted">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-text">{u.username}</td>
                      <td className="px-4 py-3 text-mono-text">{u.roleName}</td>
                      <td className="px-4 py-3 text-mono-grey">{u.department}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase ${
                            u.status === 'active' ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              u.status === 'active' ? 'bg-emerald-500' : 'bg-red-500'
                            }`}
                          />
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-mono-muted tabular-nums">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleStatus(u)}
                            className="rounded border border-mono-border bg-mono-secondary px-2.5 py-1 text-[11px] text-mono-text hover:bg-mono-elevated"
                          >
                            {u.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Logs */}
          <div className="enterprise-card overflow-hidden rounded-md">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mono-border px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-mono-white">
                Administrative Audit History
              </span>
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-mono-muted" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => {
                    setAuditSearch(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Filter actions or actors..."
                  className="h-7 w-full rounded border border-mono-border bg-mono-black pl-8 pr-2.5 text-xs text-mono-white placeholder-mono-muted outline-none focus:border-mono-grey"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mono-border bg-mono-secondary font-mono text-[10px] uppercase text-mono-grey">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Actor</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mono-border/60">
                  {pagedAudit.map((l) => (
                    <tr key={l.id} className="hover:bg-mono-elevated/40">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-mono-muted tabular-nums">
                        {new Date(l.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-mono-white">{l.actorUsername}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-mono-grey">{l.actorRole}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-mono-text">{l.action}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-mono-muted">
                        {l.entityType} {l.entityId ? `(${l.entityId})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={auditPage}
              totalPages={auditTotalPages}
              totalItems={filteredAudit.length}
              onPageChange={setAuditPage}
            />
          </div>
        </>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="enterprise-card w-full max-w-md rounded-md p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-mono-border pb-3">
              <h2 className="text-sm font-semibold text-mono-white">Create Operator Account</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-mono-muted hover:text-mono-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Username</label>
                <input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Full Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-mono-grey">Password (min 8 chars)</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Role</label>
                  <select
                    value={form.roleId}
                    onChange={(e) => setForm({ ...form, roleId: e.target.value as RoleId })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-mono-grey">Department</label>
                  <input
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="mt-1 h-9 w-full rounded border border-mono-border bg-mono-black px-3 text-mono-white"
                  />
                </div>
              </div>
              {error && (
                <div className="rounded border border-red-500/40 bg-mono-secondary p-2 text-red-400">
                  {error}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-8 rounded border border-mono-border px-3 text-mono-grey hover:text-mono-white"
                >
                  Cancel
                </button>
                <button type="submit" className="h-8 rounded bg-mono-white px-4 font-semibold text-mono-black">
                  Create Operator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
