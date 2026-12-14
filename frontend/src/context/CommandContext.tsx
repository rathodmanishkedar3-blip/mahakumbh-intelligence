'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '@/services/api';
import { AlertItem, AuthUser } from '@/types';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:4000/ws';

export interface ToastNotice {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'normal';
  timestamp: string;
}

interface CommandContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (...perms: string[]) => boolean;
  wsStatus: 'connected' | 'reconnecting' | 'disconnected';
  lastTelemetryAt: string | null;
  telemetryTick: number;
  notifications: AlertItem[];
  refreshNotifications: () => Promise<void>;
  toasts: ToastNotice[];
  dismissToast: (id: string) => void;
}

const CommandContext = createContext<CommandContextValue | null>(null);

export function CommandProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [wsStatus, setWsStatus] = useState<'connected' | 'reconnecting' | 'disconnected'>('disconnected');
  const [lastTelemetryAt, setLastTelemetryAt] = useState<string | null>(null);
  const [telemetryTick, setTelemetryTick] = useState(0);
  const [notifications, setNotifications] = useState<AlertItem[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: ToastNotice) => {
    setToasts((prev) => [toast, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 6500);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const data = await apiFetch<{ alerts: AlertItem[] }>('/alerts');
      setNotifications(data.alerts.filter((a) => a.status !== 'resolved').slice(0, 8));
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredToken(res.token);
    setUser(res.user);
  }, []);

  useEffect(() => {
    const initSession = async () => {
      const token = getStoredToken();
      if (token) {
        try {
          const res = await apiFetch<{ user: AuthUser }>('/auth/me');
          setUser(res.user);
          setAuthLoading(false);
          return;
        } catch {
          setStoredToken(null);
        }
      }

      // Direct entry without login screen: auto-authenticate default demo commander session
      try {
        await login('superadmin', 'KumbhAdmin@2027');
      } catch {
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    };

    initSession();
  }, [login]);

  useEffect(() => {
    if (!user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsStatus('disconnected');
      return;
    }

    refreshNotifications();

    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (!isLocalHost) {
      setWsStatus('connected');
      setLastTelemetryAt(new Date().toISOString());
      const pollId = setInterval(() => {
        setTelemetryTick((n) => n + 1);
        setLastTelemetryAt(new Date().toISOString());
        refreshNotifications();
      }, 8000);
      return () => clearInterval(pollId);
    }

    let stopped = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (stopped) return;
      setWsStatus('reconnecting');
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            payload?: any;
            timestamp?: string;
          };
          if (msg.timestamp) setLastTelemetryAt(msg.timestamp);
          if (
            msg.type === 'SIMULATION_TICK' ||
            msg.type === 'ZONE_UPDATED' ||
            msg.type === 'LOCATION_UPDATED' ||
            msg.type === 'INCIDENT_CREATED' ||
            msg.type === 'INCIDENT_UPDATED' ||
            msg.type === 'ALERT_UPDATED' ||
            msg.type === 'SETTINGS_UPDATED'
          ) {
            setTelemetryTick((n) => n + 1);
          }
          if (msg.type === 'ALERT_CREATED') {
            setTelemetryTick((n) => n + 1);
            refreshNotifications();
            pushToast({
              id: `${Date.now()}-${Math.random()}`,
              title: msg.payload?.title || '[SIMULATED] New Operational Alert',
              severity: msg.payload?.severity || 'medium',
              timestamp: msg.timestamp || new Date().toISOString(),
            });
          }
          if (msg.type === 'ALERT_UPDATED') {
            refreshNotifications();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!stopped) {
          setWsStatus('reconnecting');
          reconnectTimer = setTimeout(connect, 3500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();
    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [user, refreshNotifications, pushToast]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
  }, []);

  const hasPermission = useCallback(
    (...perms: string[]) => {
      if (!user) return false;
      if (user.permissions.includes('*')) return true;
      return perms.some((p) => user.permissions.includes(p));
    },
    [user],
  );

  return (
    <CommandContext.Provider
      value={{
        user,
        authLoading,
        login,
        logout,
        hasPermission,
        wsStatus,
        lastTelemetryAt,
        telemetryTick,
        notifications,
        refreshNotifications,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </CommandContext.Provider>
  );
}

export function useCommand(): CommandContextValue {
  const ctx = useContext(CommandContext);
  if (!ctx) throw new Error('useCommand must be used inside CommandProvider');
  return ctx;
}
