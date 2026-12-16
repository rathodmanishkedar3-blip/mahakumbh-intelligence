'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Lock, Shield, UserCheck } from 'lucide-react';
import { useCommand } from '@/context/CommandContext';

const DEMO_ACCOUNTS = [
  {
    username: 'superadmin',
    pass: 'KumbhAdmin@2027',
    role: 'Super Administrator',
    desc: 'Full governance, RBAC, zones, alerts & settings',
  },
  {
    username: 'iccc_commander',
    pass: 'Command@2027',
    role: 'Command Center Administrator',
    desc: 'Operations, density thresholds, zones & exports',
  },
  {
    username: 'zone_ramkund',
    pass: 'ZoneOps@2027',
    role: 'Zone Officer',
    desc: 'Ramkund sector locations, alert ack & incident updates',
  },
  {
    username: 'ems_dispatch',
    pass: 'Rescue@2027',
    role: 'Emergency Response Operator',
    desc: 'Create, assign & resolve alerts and emergencies',
  },
  {
    username: 'observer_desk',
    pass: 'Observe@2027',
    role: 'Read-only Observer',
    desc: 'Situational awareness across GIS & dashboards',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useCommand();
  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('KumbhAdmin@2027');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError(null);
    setSubmitting(true);
    try {
      await login(u, p);
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-mono-black p-4">
      <div className="grid w-full max-w-4xl gap-5 md:grid-cols-5">
        <div className="enterprise-card rounded-md p-6 md:col-span-3">
          <div className="flex items-center gap-3 border-b border-mono-border pb-4">
            <div className="flex h-10 w-12 items-center justify-center overflow-hidden rounded border border-mono-border bg-white p-0.5">
              <img src="/kumbh360-logo.jpg" alt="Kumbh 360" className="h-full w-full object-contain" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-wider text-mono-white">
                Kumbh 360
              </h1>
              <p className="text-xs text-mono-grey">
                Integrated Crowd Intelligence & Mela Operations Platform
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase text-mono-text">
              Simhastha 2027 • Nashik–Trimbakeshwar
            </span>
            <span className="inline-flex items-center gap-1.5 rounded border border-mono-border bg-mono-secondary px-2 py-0.5 font-mono text-[10px] uppercase text-mono-grey">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              DEMO MODE • SIMULATED TELEMETRY
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-mono-grey">
                Operator Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="mt-1.5 h-10 w-full rounded border border-mono-border bg-mono-black px-3 text-sm text-mono-white outline-none transition focus:border-mono-white"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-mono-grey">
                Access Passphrase
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="mt-1.5 h-10 w-full rounded border border-mono-border bg-mono-black px-3 text-sm text-mono-white outline-none transition focus:border-mono-white"
              />
            </div>

            {error && (
              <div className="rounded border border-red-500/40 bg-mono-secondary px-3 py-2 text-xs text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex h-10 w-full items-center justify-center gap-2 rounded bg-mono-white px-4 text-xs font-semibold text-mono-black transition hover:bg-mono-light disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              {submitting ? 'Verifying Credentials...' : 'Authenticate to Command Center'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <p className="mt-5 border-t border-mono-border pt-4 text-[11px] leading-relaxed text-mono-muted">
            Credentials are verified server-side via scrypt hashes with HMAC-SHA256 session tokens
            and Role-Based Access Control (RBAC). All map boundaries and crowd metrics represent
            simulated demonstration data.
          </p>
        </div>

        <div className="enterprise-card rounded-md p-5 md:col-span-2">
          <div className="flex items-center gap-2 border-b border-mono-border pb-3">
            <Shield className="h-4 w-4 text-mono-white" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-mono-white">
              Demo Role Profiles
            </h2>
          </div>
          <p className="mt-2.5 text-xs text-mono-grey">
            Select an operator role to evaluate RBAC permissions:
          </p>
          <div className="mt-3 space-y-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                disabled={submitting}
                onClick={() => quickLogin(acc.username, acc.pass)}
                className="w-full rounded border border-mono-border bg-mono-secondary p-2.5 text-left transition hover:border-mono-grey hover:bg-mono-elevated"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-mono-white">{acc.role}</span>
                  <UserCheck className="h-3.5 w-3.5 text-mono-grey" />
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-mono-grey">{acc.username}</div>
                <div className="mt-0.5 text-[11px] text-mono-muted">{acc.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
