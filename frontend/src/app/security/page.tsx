'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Navigation, PhoneCall, Send, Shield, ShieldAlert } from 'lucide-react';
import { apiFetch, haversineDistanceKmClient } from '@/services/api';
import { LocationStatusBadge, SimulatedTag } from '@/components/ui/Badges';
import { useCommand } from '@/context/CommandContext';
import type { CitizenReport, FacilityItem, Zone } from '@/types';

const SECURITY_FILTERS = [
  'All',
  'Police Stations',
  'Temporary Posts',
  'Assistance Booths',
  'Women Desks',
  'Traffic Police',
  'Fire & Control Rooms',
] as const;

export default function SecurityPage() {
  const { hasPermission } = useCommand();
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [reports, setReports] = useState<CitizenReport[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [filter, setFilter] = useState<(typeof SECURITY_FILTERS)[number]>('All');

  const [form, setForm] = useState({
    title: '',
    category: 'crowd_surge',
    locationName: '',
    zoneId: 'Z-01',
    description: '',
    reporterAlias: 'Citizen / Volunteer Desk',
  });
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);

  const loadAll = () => {
    Promise.all([
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=police_station'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=police_assistance_booth'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=fire_station'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities?category=control_room'),
      apiFetch<{ reports: CitizenReport[] }>('/citizen-reports'),
      apiFetch<{ zones: Zone[] }>('/zones'),
    ])
      .then(([p1, p2, p3, p4, cr, z]) => {
        setFacilities([...(p1.facilities || []), ...(p2.facilities || []), ...(p3.facilities || []), ...(p4.facilities || [])]);
        setReports(cr.reports || []);
        setZones(z.zones || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredPosts = useMemo(() => {
    return facilities
      .map((f) => ({
        ...f,
        distKm: haversineDistanceKmClient(20.0085, 73.7921, f.latitude, f.longitude),
        unitTag: String(f.meta?.securityUnit || ''),
      }))
      .filter((f) => {
        if (filter === 'All') return true;
        if (filter === 'Police Stations') return f.category === 'police_station' && !f.unitTag.includes('Temporary');
        if (filter === 'Temporary Posts') return f.unitTag.includes('Temporary');
        if (filter === 'Assistance Booths') return f.category === 'police_assistance_booth';
        if (filter === 'Women Desks') return f.unitTag.includes('Women') || f.name.toLowerCase().includes('women');
        if (filter === 'Traffic Police') return f.unitTag.includes('Traffic') || f.name.toLowerCase().includes('traffic');
        if (filter === 'Fire & Control Rooms') return f.category === 'fire_station' || f.category === 'control_room';
        return true;
      })
      .sort((a, b) => a.distKm - b.distKm);
  }, [facilities, filter]);

  const submitCitizenReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMsg(null);
    try {
      await apiFetch('/citizen-reports', { method: 'POST', body: JSON.stringify(form) });
      setForm({ title: '', category: 'crowd_surge', locationName: '', zoneId: 'Z-01', description: '', reporterAlias: 'Citizen / Volunteer Desk' });
      setSubmitMsg('Citizen/Volunteer report queued cleanly to Security Admin triage.');
      loadAll();
    } catch (err: unknown) {
      setSubmitMsg(err instanceof Error ? err.message : 'Failed to submit report');
    }
  };

  const advanceReport = async (id: string, status: CitizenReport['status']) => {
    await apiFetch(`/citizen-reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, assignedUnit: status === 'dispatched' ? 'Mela Quick Response Unit-01' : undefined }),
    }).catch(() => {});
    loadAll();
  };

  const canTriage = hasPermission('citizen_reports:triage') || hasPermission('incidents:write');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">Police, Fire & Citizen Incident Operations</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            6 Security Units · National 112 Police · 1091 Women Helpline · 101 Fire + Citizen/Volunteer Reporting Queue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <a href="tel:112" className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1.5 font-semibold text-mono-black">
            <PhoneCall className="h-3.5 w-3.5" /> Police 112
          </a>
          <a href="tel:1091" className="inline-flex items-center gap-1 rounded border border-mono-border bg-mono-card px-2.5 py-1.5 text-mono-white">
            Women 1091
          </a>
          <a href="tel:101" className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-red-400">
            Fire 101
          </a>
        </div>
      </div>

      {/* 6 Filters */}
      <div className="flex flex-wrap gap-1.5">
        {SECURITY_FILTERS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setFilter(tag)}
            className={`rounded border px-3 py-1.5 text-xs transition-colors ${
              filter === tag
                ? 'border-mono-white bg-mono-white text-mono-black font-medium'
                : 'enterprise-card text-mono-grey hover:text-mono-white'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Posts Grid */}
        <div className="space-y-2.5 lg:col-span-6">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-mono-white">
            Security & Emergency Posts ({filteredPosts.length})
          </h2>
          {filteredPosts.map((f) => (
            <div key={f.id} className="enterprise-card rounded-md p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase text-mono-grey">{f.category.replace(/_/g, ' ')}</span>
                  <h3 className="text-sm font-semibold text-mono-white">{f.name}</h3>
                </div>
                <LocationStatusBadge status={f.status} />
              </div>
              <p className="mt-1 flex items-start gap-1 text-xs text-mono-grey">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {f.address}
              </p>
              <div className="mt-2.5 flex items-center justify-between border-t border-mono-border pt-2 font-mono text-[11px] text-mono-grey">
                <span>Contact: {f.contact || '112 Unified Command'}</span>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded bg-mono-white px-2.5 py-1 text-[11px] font-medium text-mono-black"
                >
                  <Navigation className="h-3 w-3" /> Route ({f.distKm} km)
                </a>
              </div>
            </div>
          ))}
        </div>

        {/* Citizen / Volunteer Incident Queue */}
        <div className="space-y-3 lg:col-span-6">
          <form onSubmit={submitCitizenReport} className="enterprise-card space-y-3 rounded-md p-4">
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-amber-400">
              <ShieldAlert className="h-4 w-4" /> Citizen / Volunteer Incident Report Intake
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                required
                placeholder="Incident summary title..."
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white sm:col-span-2"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
              >
                <option value="crowd_surge">Crowd Bottleneck / Surge</option>
                <option value="medical">Medical Assistance</option>
                <option value="missing_person">Missing Person Desk</option>
                <option value="infrastructure">Water / Utility Fault</option>
                <option value="security">Suspicious Activity / Lost Item</option>
              </select>
              <select
                value={form.zoneId}
                onChange={(e) => setForm({ ...form, zoneId: e.target.value })}
                className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} · {z.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Exact Gate / Landmark..."
                value={form.locationName}
                onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
              />
              <input
                placeholder="Reporter / Volunteer Unit"
                value={form.reporterAlias}
                onChange={(e) => setForm({ ...form, reporterAlias: e.target.value })}
                className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white"
              />
              <textarea
                required
                rows={2}
                placeholder="Describe field observation cleanly..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="rounded border border-mono-border bg-mono-surface px-2.5 py-1.5 text-xs text-mono-white sm:col-span-2"
              />
            </div>
            {submitMsg && <div className="text-xs text-emerald-400">{submitMsg}</div>}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-medium text-mono-black hover:opacity-90"
            >
              <Send className="h-3.5 w-3.5" /> Submit to Security Queue
            </button>
          </form>

          <div className="enterprise-card rounded-md p-4">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-mono-white">
              Transparent Citizen Report Triage Queue ({reports.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {reports.map((r) => (
                <div key={r.id} className="rounded border border-mono-border bg-mono-surface p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-mono-grey">
                        {r.id} · {r.category} · {r.reporterAlias}
                      </span>
                      <h3 className="text-xs font-semibold text-mono-white">{r.title}</h3>
                    </div>
                    <span className="rounded border border-mono-border px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-400">
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-mono-grey">{r.description}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-mono-border pt-2 text-[10px] text-mono-grey">
                    <span>Location: {r.locationName} {r.assignedUnit ? `· Assigned: ${r.assignedUnit}` : ''}</span>
                    {canTriage && (
                      <div className="flex gap-1.5">
                        {r.status === 'submitted' && (
                          <button type="button" onClick={() => advanceReport(r.id, 'triaged')} className="rounded border border-mono-border px-2 py-0.5 text-mono-white hover:bg-mono-elevated">
                            Triage
                          </button>
                        )}
                        {(r.status === 'submitted' || r.status === 'triaged') && (
                          <button type="button" onClick={() => advanceReport(r.id, 'dispatched')} className="rounded border border-mono-border px-2 py-0.5 text-mono-white hover:bg-mono-elevated">
                            Dispatch
                          </button>
                        )}
                        {r.status !== 'resolved' && (
                          <button type="button" onClick={() => advanceReport(r.id, 'resolved')} className="rounded bg-mono-white px-2 py-0.5 font-medium text-mono-black">
                            Resolve
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
