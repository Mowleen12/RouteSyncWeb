import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AnalyticsSnapshot,
  AppUser,
  SyncResponse,
  WorkspacePayload,
} from '../types/routesync';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'warning';
  text: string;
  actionLabel?: string;
}

export interface BootstrapStatus {
  needsSetup: boolean;
  passcodeConfigured: boolean;
  supabaseConnected: boolean;
  supabaseHost: string | null;
}

interface AppContextValue {
  route: string;
  navigate: (to: string) => void;
  token: string | null;
  currentUser: AppUser | null;
  bootstrapStatus: BootstrapStatus;
  workspace: WorkspacePayload | null;
  revision: number | null;
  institutionId: string | null;
  setInstitutionId: (institutionId: string) => void;
  campusFilter: string;
  setCampusFilter: (campus: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  realtimeLive: boolean;
  toasts: ToastMessage[];
  showToast: (tone: ToastMessage['tone'], text: string, actionLabel?: string) => void;
  dismissToast: (id: string) => void;
  setSession: (token: string, user: AppUser) => void;
  logout: () => void;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  refreshWorkspace: (campusOverride?: string) => Promise<void>;
  refreshBootstrapStatus: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() => {
    const path = window.location.pathname;
    return path === '/' ? '/login' : path;
  });
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [revision, setRevision] = useState<number | null>(null);
  const [institutionId, setInstitutionIdState] = useState<string | null>(null);
  const [campusFilter, setCampusFilterState] = useState<string>('all');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [realtimeLive, setRealtimeLive] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus>({
    needsSetup: false,
    passcodeConfigured: false,
    supabaseConnected: false,
    supabaseHost: null,
  });

  const abortStreamRef = useRef<AbortController | null>(null);
  const pollingErrorReportedRef = useRef(false);
  const revisionRef = useRef<number | null>(null);
  const institutionIdRef = useRef<string | null>(null);
  const campusFilterRef = useRef<string>('all');
  const workspaceRef = useRef<WorkspacePayload | null>(null);

  const applyRevision = useCallback((next: number | null) => {
    revisionRef.current = next;
    setRevision(next);
  }, []);

  const applyWorkspace = useCallback((next: WorkspacePayload | null) => {
    workspaceRef.current = next;
    setWorkspace(next);
    if (next?.institution?.id) {
      if (next.revision !== undefined) applyRevision(next.revision);
      if (!institutionIdRef.current) {
        institutionIdRef.current = next.institution.id;
        setInstitutionIdState(next.institution.id);
      }
    }
  }, [applyRevision]);

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname;
      setRoute(p === '/' ? '/login' : p);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const clean = to.startsWith('/') ? to : `/${to}`;
    if (window.location.pathname !== clean) {
      window.history.pushState({}, '', clean);
    }
    setRoute(clean);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const showToast = useCallback((tone: ToastMessage['tone'], text: string, actionLabel?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, tone, text, actionLabel }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/bootstrap-status');
      if (res.ok) {
        const data = (await res.json()) as BootstrapStatus;
        setBootstrapStatus(data);
      }
    } catch {
      // Ignore network hiccup on startup
    }
  }, []);

  useEffect(() => {
    refreshBootstrapStatus();
  }, [refreshBootstrapStatus]);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers || {});
      if (!headers.has('Content-Type') && init?.body && typeof init.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 && token) {
          setToken(null);
          setCurrentUser(null);
          setWorkspace(null);
          navigate('/login');
        }
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token, navigate]
  );

  const refreshWorkspace = useCallback(
    async (campusOverride?: string, force = false) => {
      if (!token) return;
      const targetCampus = campusOverride ?? campusFilterRef.current;
      const params = new URLSearchParams({ campus: targetCampus });
      if (institutionIdRef.current) params.set('institutionId', institutionIdRef.current);
      if (!force && revisionRef.current !== null) {
        params.set('revision', String(revisionRef.current));
      }
      try {
        const data = await apiFetch<SyncResponse<WorkspacePayload>>(`/api/workspace?${params}`);
        if (data.changed && data.data) {
          applyWorkspace(data.data);
          applyRevision(data.revision);
        }
        setRealtimeLive(true);
        pollingErrorReportedRef.current = false;
      } catch (err: any) {
        setRealtimeLive(false);
        if (!pollingErrorReportedRef.current) {
          showToast('error', err?.message || 'Failed to sync workspace');
          pollingErrorReportedRef.current = true;
        }
      }
    },
    [token, apiFetch, showToast, applyWorkspace, applyRevision]
  );

  const setCampusFilter = useCallback(
    (campus: string) => {
      campusFilterRef.current = campus;
      setCampusFilterState(campus);
      if (token) {
        refreshWorkspace(campus, true);
      }
    },
    [token, refreshWorkspace]
  );

  const setInstitutionId = useCallback(
    (nextInstitutionId: string) => {
      institutionIdRef.current = nextInstitutionId;
      setInstitutionIdState(nextInstitutionId);
      applyRevision(null);
      applyWorkspace(null);
      if (token) {
        refreshWorkspace(undefined, true);
      }
    },
    [token, refreshWorkspace, applyRevision, applyWorkspace]
  );

  const setSession = useCallback((newToken: string, user: AppUser) => {
    setToken(newToken);
    setCurrentUser(user);
    const nextInstitution = user.tenantId || null;
    institutionIdRef.current = nextInstitution;
    setInstitutionIdState(nextInstitution);
    applyRevision(null);
  }, [applyRevision]);

  const logout = useCallback(() => {
    if (abortStreamRef.current) {
      abortStreamRef.current.abort();
      abortStreamRef.current = null;
    }
    setToken(null);
    setCurrentUser(null);
    applyWorkspace(null);
    applyRevision(null);
    institutionIdRef.current = null;
    setInstitutionIdState(null);
    setRealtimeLive(false);
    navigate('/login');
  }, [navigate, applyWorkspace, applyRevision]);

  // Fetch initial workspace, poll revision every 3s, and keep the SSE stream for instant updates
  useEffect(() => {
    if (!token) return;
    refreshWorkspace(undefined, true);

    const ctrl = new AbortController();
    abortStreamRef.current = ctrl;

    async function connectStream() {
      try {
        const res = await fetch('/api/realtime/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) return;
        setRealtimeLive(true);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              if (line.startsWith('data:')) dataStr += line.slice(5).trim();
            }
            if (!dataStr) continue;
            try {
              const payload = JSON.parse(dataStr);
              if (eventName === 'workspace_update') {
                const next = payload as WorkspacePayload;
                if (!workspaceRef.current || next.institution?.id === workspaceRef.current.institution?.id) {
                  workspaceRef.current = next;
                  setWorkspace(next);
                }
              } else if (eventName === 'telemetry_tick') {
                const tick = payload as {
                  institutionId?: string;
                  analytics: AnalyticsSnapshot;
                  vehicles: Array<{
                    id: string;
                    mapX: number;
                    mapY: number;
                    lat?: number;
                    lng?: number;
                    gpsStatusText: string;
                    onboardCount: number;
                  }>;
                };
                if (!tick.institutionId || tick.institutionId !== workspaceRef.current?.institution?.id) continue;
                setWorkspace((prev) => {
                  if (!prev) return prev;
                  const vMap = new Map(tick.vehicles.map((v) => [v.id, v]));
                  const next = {
                    ...prev,
                    analytics: tick.analytics,
                    vehicles: prev.vehicles.map((v) => {
                      const upd = vMap.get(v.id);
                      return upd ? { ...v, ...upd } : v;
                    }),
                  };
                  workspaceRef.current = next;
                  return next;
                });
              }
            } catch {
              // Ignore malformed event chunk
            }
          }
        }
      } catch {
        setRealtimeLive(false);
      }
    }

    connectStream();

    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshWorkspace();
      }
    }, 3000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshWorkspace();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(refreshInterval);
      document.removeEventListener('visibilitychange', onVisibility);
      ctrl.abort();
      setRealtimeLive(false);
    };
  }, [token, refreshWorkspace]);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        token,
        currentUser,
        bootstrapStatus,
        workspace,
        revision,
        institutionId,
        setInstitutionId,
        campusFilter,
        setCampusFilter,
        globalSearch,
        setGlobalSearch,
        realtimeLive,
        toasts,
        showToast,
        dismissToast,
        setSession,
        logout,
        apiFetch,
        refreshWorkspace,
        refreshBootstrapStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
