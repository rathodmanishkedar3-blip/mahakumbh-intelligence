'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, haversineDistanceKmClient } from '@/services/api';
import { useCommand } from '@/context/CommandContext';
import { DensityBadge, SimulatedTag } from '@/components/ui/Badges';
import type { FacilityItem, Zone } from '@/types';

const DynamicLiveLocationMap = dynamic(() => import('@/components/gis/LiveLocationMapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="enterprise-card flex h-[540px] items-center justify-center rounded-md">
      <span className="font-mono text-xs uppercase tracking-widest text-mono-grey">
        Initializing Proximity Crowd Map...
      </span>
    </div>
  ),
});

type PairingState = 'unpaired' | 'pairing' | 'paired_gps' | 'paired_demo' | 'error';

export default function LiveLocationPage() {
  const { telemetryTick } = useCommand();

  const [zones, setZones] = useState<Zone[]>([]);
  const [zonesGeo, setZonesGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);

  const [pairingState, setPairingState] = useState<PairingState>('unpaired');
  const [pairingPopupOpen, setPairingPopupOpen] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number; updatedAt: string } | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | null>(5);

  const watchIdRef = useRef<number | null>(null);

  const loadCrowdAndFacilities = useCallback(() => {
    Promise.all([
      apiFetch<{ zones: Zone[] }>('/zones'),
      apiFetch<{ layers: { zones: GeoJSON.FeatureCollection } }>('/gis/layers'),
      apiFetch<{ facilities: FacilityItem[] }>('/facilities'),
    ])
      .then(([zRes, gRes, fRes]) => {
        setZones(zRes.zones || []);
        setZonesGeo(gRes.layers?.zones || null);
        setFacilities(fRes.facilities || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadCrowdAndFacilities();
  }, [loadCrowdAndFacilities, telemetryTick]);

  const clearGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearGpsWatch();
  }, [clearGpsWatch]);

  const startLiveGpsPairing = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPairingState('error');
      setPairingPopupOpen(true);
      setErrorMessage(
        'This browser or device does not expose GPS Geolocation APIs. Please enable location permissions or test using Simulated Nashik GPS.',
      );
      return;
    }

    setPairingState('pairing');
    setErrorMessage(null);
    clearGpsWatch();

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 40,
          updatedAt: new Date().toISOString(),
        });
        setPairingState('paired_gps');
        setPairingPopupOpen(false);
        setErrorMessage(null);

        watchIdRef.current = navigator.geolocation.watchPosition(
          (livePos) => {
            setCoords({
              lat: livePos.coords.latitude,
              lng: livePos.coords.longitude,
              accuracy: livePos.coords.accuracy || 40,
              updatedAt: new Date().toISOString(),
            });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
        );
      },
      (err) => {
        setPairingState('error');
        setPairingPopupOpen(true);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMessage(
            'Location permission is turned off or blocked. Click the lock/location icon in your browser address bar, set Location to "Allow", then click Retry Pairing.',
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setErrorMessage(
            'Device location signal is unavailable. Please turn on Location / GPS in Windows or mobile system settings and pair again.',
          );
        } else {
          setErrorMessage('GPS lock timed out. Ensure device Location is enabled and retry pairing.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }, [clearGpsWatch]);

  // Auto-pair silently only if browser geolocation permission is already granted
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') {
            startLiveGpsPairing();
          } else {
            setPairingState(res.state === 'denied' ? 'error' : 'unpaired');
            setPairingPopupOpen(true);
            if (res.state === 'denied') {
              setErrorMessage(
                'Browser Location access is currently blocked. Turn on Location permission in site settings and click Retry Pairing.',
              );
            }
          }
        })
        .catch(() => {
          setPairingPopupOpen(true);
        });
    }
  }, [startLiveGpsPairing]);

  const activateSimulatedDemoPairing = () => {
    clearGpsWatch();
    setCoords({
      lat: 20.0082,
      lng: 73.7918,
      accuracy: 25,
      updatedAt: new Date().toISOString(),
    });
    setPairingState('paired_demo');
    setPairingPopupOpen(false);
    setErrorMessage(null);
  };

  const unpairDevice = () => {
    clearGpsWatch();
    setCoords(null);
    setPairingState('unpaired');
    setErrorMessage(null);
    setPairingPopupOpen(true);
  };

  const rankedZones = useMemo(() => {
    const refLat = coords?.lat ?? 20.0082;
    const refLng = coords?.lng ?? 73.7918;
    return zones
      .map((z) => ({
        ...z,
        distKm: haversineDistanceKmClient(refLat, refLng, z.centroidLat, z.centroidLng),
      }))
      .filter((z) => radiusKm === null || z.distKm <= radiusKm)
      .sort((a, b) => a.distKm - b.distKm);
  }, [zones, coords, radiusKm]);

  const rankedFacilities = useMemo(() => {
    const refLat = coords?.lat ?? 20.0082;
    const refLng = coords?.lng ?? 73.7918;
    return facilities
      .map((f) => ({
        ...f,
        distKm: haversineDistanceKmClient(refLat, refLng, f.latitude, f.longitude),
      }))
      .filter((f) => radiusKm === null || f.distKm <= radiusKm)
      .sort((a, b) => a.distKm - b.distKm);
  }, [facilities, coords, radiusKm]);

  const highRiskNearby = rankedZones.filter((z) => z.densityStatus === 'high' || z.densityStatus === 'critical');
  const isPaired = (pairingState === 'paired_gps' || pairingState === 'paired_demo') && coords !== null;

  return (
    <div className="relative space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <LocateFixed className="h-5 w-5 text-mono-white" />
            <h1 className="text-lg font-semibold text-mono-white">Live Location & Nearby Crowd Radar</h1>
            <SimulatedTag />
          </div>
          <p className="mt-0.5 text-xs text-mono-grey">
            Pair your live device GPS to inspect nearby crowd density zones, congestion warnings & closest essential Mela services
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPaired ? (
            <>
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] ${
                  pairingState === 'paired_gps'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                }`}
              >
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {pairingState === 'paired_gps' ? 'GPS PAIRED · LIVE' : 'DEMO GPS PAIRED'}
              </span>
              <button
                type="button"
                onClick={startLiveGpsPairing}
                className="inline-flex items-center gap-1 rounded border border-mono-border bg-mono-card px-2.5 py-1.5 text-xs text-mono-white hover:bg-mono-elevated"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Re-Pair GPS
              </button>
              <button
                type="button"
                onClick={unpairDevice}
                className="inline-flex items-center gap-1 rounded border border-mono-border bg-mono-card px-2.5 py-1.5 text-xs text-mono-grey hover:text-mono-white"
              >
                Unpair
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setPairingPopupOpen(true)}
              className="inline-flex items-center gap-1.5 rounded bg-mono-white px-3 py-1.5 text-xs font-semibold text-mono-black"
            >
              <LocateFixed className="h-3.5 w-3.5" /> Pair Location
            </button>
          )}
        </div>
      </div>

      {/* Radius & Paired Telemetry Bar */}
      <div className="enterprise-card flex flex-wrap items-center justify-between gap-3 rounded-md px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="font-mono text-[11px] text-mono-white">
            {coords ? (
              <>
                Device Coordinates: <span className="text-emerald-400">{coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</span> (±{Math.round(coords.accuracy)}m)
              </>
            ) : (
              <span className="text-amber-400">Location not paired yet — enable GPS in the pairing prompt</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded border border-mono-border bg-mono-surface p-0.5">
          {[
            { label: '1 km', val: 1 },
            { label: '3 km', val: 3 },
            { label: '5 km', val: 5 },
            { label: 'All Sectors', val: null },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setRadiusKm(opt.val)}
              className={`rounded px-2.5 py-1 font-mono text-[10px] transition-colors ${
                radiusKm === opt.val ? 'bg-mono-white text-mono-black font-semibold' : 'text-mono-grey hover:text-mono-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Congestion Nearby Alert Banner */}
      {isPaired && highRiskNearby.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Nearby Crowd Advisory (Simulated):</strong> {highRiskNearby.length} sector(s) near your paired location are at High/Critical density — closest is{' '}
              <strong>
                {highRiskNearby[0].code} ({highRiskNearby[0].name})
              </strong>{' '}
              ({highRiskNearby[0].occupancyPct}% occupied, {highRiskNearby[0].distKm} km away).
            </span>
          </div>
        </div>
      )}

      {/* Main Split View: Map + Nearby Crowd & Essential Services */}
      <div className={`grid grid-cols-1 gap-4 lg:grid-cols-12 ${!isPaired ? 'pointer-events-none select-none opacity-35 blur-[1px]' : ''}`}>
        <div className="lg:col-span-7">
          <DynamicLiveLocationMap
            userLat={coords?.lat ?? 20.0082}
            userLng={coords?.lng ?? 73.7918}
            accuracyMeters={coords?.accuracy ?? 40}
            isSimulatedGps={pairingState === 'paired_demo'}
            radiusKm={radiusKm}
            zones={rankedZones}
            zonesGeo={zonesGeo}
            facilities={rankedFacilities}
          />
        </div>

        <div className="space-y-4 lg:col-span-5">
          {/* Nearby Crowd Density Zones */}
          <div className="enterprise-card rounded-md p-3.5">
            <div className="flex items-center justify-between border-b border-mono-border pb-2">
              <span className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-mono-white">
                <Users className="h-3.5 w-3.5" /> Live Crowd Nearby ({rankedZones.length} Zones)
              </span>
              <span className="font-mono text-[10px] text-mono-grey">Simulated Telemetry</span>
            </div>

            <div className="mt-2.5 max-h-[250px] space-y-2 overflow-y-auto pr-1">
              {rankedZones.length === 0 && (
                <p className="py-4 text-center text-xs text-mono-grey">
                  No Mela zones within {radiusKm} km of your current coordinates. Select &quot;All Sectors&quot; above to view Nashik–Trimbakeshwar zones.
                </p>
              )}
              {rankedZones.map((z) => (
                <div key={z.id} className="rounded border border-mono-border bg-mono-surface p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-semibold text-mono-white">{z.code}</span>
                        <span className="text-xs font-semibold text-mono-white">{z.name}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-mono-grey">
                        {z.distKm} km away · Est. {z.currentPopulation.toLocaleString('en-IN')} ({z.occupancyPct}%)
                      </div>
                    </div>
                    <DensityBadge level={z.densityStatus} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Nearest Essential Support */}
          <div className="enterprise-card rounded-md p-3.5">
            <div className="flex items-center justify-between border-b border-mono-border pb-2">
              <span className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-mono-white">
                <Compass className="h-3.5 w-3.5" /> Closest Essential Services ({rankedFacilities.length})
              </span>
            </div>
            <div className="mt-2.5 max-h-[210px] space-y-2 overflow-y-auto pr-1">
              {rankedFacilities.slice(0, 6).map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded border border-mono-border bg-mono-surface p-2.5 text-xs">
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-medium text-mono-white">{f.name}</div>
                    <div className="font-mono text-[10px] text-mono-grey">
                      {f.category.replace(/_/g, ' ')} · {f.distKm} km
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-mono-white px-2 py-1 text-[10px] font-medium text-mono-black"
                  >
                    <Navigation className="h-3 w-3" /> Route
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Mini Error & Location Pairing Pop-up Window */}
      {pairingPopupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="location-pair-title"
            className="enterprise-card w-full max-w-md rounded-lg border-2 border-mono-border p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                    pairingState === 'error'
                      ? 'border-red-500/50 bg-red-500/15 text-red-400'
                      : 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {pairingState === 'error' ? <ShieldAlert className="h-5 w-5" /> : <LocateFixed className="h-5 w-5" />}
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-amber-400">
                    {pairingState === 'error' ? 'LOCATION PERMISSION REQUIRED' : 'DEVICE GPS PAIRING NEEDED'}
                  </div>
                  <h2 id="location-pair-title" className="text-sm font-semibold text-mono-white">
                    Turn On Location &amp; Pair Device
                  </h2>
                </div>
              </div>

              {isPaired && (
                <button
                  type="button"
                  onClick={() => setPairingPopupOpen(false)}
                  className="rounded p-1 text-mono-grey hover:text-mono-white"
                  aria-label="Close pairing dialog"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <p className="mt-3 text-xs leading-relaxed text-mono-grey">
              To display live crowd density around your position, calculate safe distances to nearby bathing ghats, and locate
              the closest medical/police booths, Kumbh 360 needs your browser location turned on and paired.
            </p>

            {/* Mini Error Alert Box when permission denied or GPS disabled */}
            {errorMessage && (
              <div className="mt-3 rounded border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Location Signal Error
                </div>
                <p className="mt-1 leading-relaxed">{errorMessage}</p>
              </div>
            )}

            <div className="mt-3 rounded border border-mono-border bg-mono-surface p-2.5 text-[11px] text-mono-grey">
              <div className="flex items-center gap-1.5 font-medium text-mono-white">
                <MapPin className="h-3.5 w-3.5 text-emerald-400" /> Quick Steps to Pair:
              </div>
              <ol className="mt-1 list-inside list-decimal space-y-0.5">
                <li>Ensure Location/GPS is enabled in your OS or mobile settings.</li>
                <li>Click <strong>Turn On Location &amp; Pair</strong> below and press <strong>Allow</strong>.</li>
              </ol>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={pairingState === 'pairing'}
                onClick={startLiveGpsPairing}
                className="flex w-full items-center justify-center gap-2 rounded bg-mono-white px-4 py-2 text-xs font-semibold text-mono-black hover:opacity-90 disabled:opacity-60"
              >
                {pairingState === 'pairing' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Acquiring Device GPS Lock...
                  </>
                ) : pairingState === 'error' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Location &amp; Pair
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Turn On Location &amp; Pair
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={activateSimulatedDemoPairing}
                className="flex w-full items-center justify-center gap-1.5 rounded border border-mono-border bg-mono-surface px-4 py-2 text-xs text-mono-text hover:bg-mono-elevated"
              >
                <Compass className="h-3.5 w-3.5 text-mono-grey" />
                Pair With Simulated Ramkund GPS (Demo Preview)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
