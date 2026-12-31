import axios from 'axios';
import { getTabItem, setTabItem, removeTabItem } from '../utils/tabSession';

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const rawBase = import.meta.env.VITE_API_BASE_URL;
const normalizedBaseURL = rawBase
  ? (rawBase.endsWith('/api') ? rawBase : `${rawBase.replace(/\/+$/, '')}/api`)
  : '/api';

export const api = axios.create({
  baseURL: normalizedBaseURL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let authInFlight: Promise<string | null> | null = null;
let refreshPromise: Promise<string | null> | null = null;
let backendCooldownUntil = 0;
let recoveryProbePromise: Promise<boolean> | null = null;
let wasBackendOffline = false;

const waitForBackendRecovery = async (): Promise<boolean> => {
  if (Date.now() < backendCooldownUntil) {
    return false;
  }
  if (recoveryProbePromise) {
    return recoveryProbePromise;
  }

  recoveryProbePromise = (async () => {
    const maxChecks = 7;
    for (let i = 0; i < maxChecks; i++) {
      if (i > 0) await delay(2000);
      try {
        const res = await axios.get('/actuator/health', { timeout: 3000 });
        const st = res.data?.status;
        if (res.status === 200 && st === 'UP') {
          backendCooldownUntil = 0;
          if (wasBackendOffline && typeof window !== 'undefined') {
            wasBackendOffline = false;
            window.dispatchEvent(new CustomEvent('cafe_data_updated', { detail: { recovered: true } }));
          }
          return true;
        }
        // Only keep polling if Vite explicitly indicates backend is STARTING
        if (st !== 'STARTING' && i >= 1) {
          break;
        }
      } catch {
        if (i >= 1) break;
      }
    }
    wasBackendOffline = true;
    backendCooldownUntil = Date.now() + 8000;
    return false;
  })().finally(() => {
    recoveryProbePromise = null;
  });

  return recoveryProbePromise;
};

/**
 * Validates whether a token string is a well-formed JWT and has not expired.
 */
export const isTokenValid = (token: string | null | undefined): boolean => {
  if (!token || typeof token !== 'string') return false;
  if (token.startsWith('dev_') || token.startsWith('admin_dev_') || token.startsWith('local_branch_')) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);
    if (payload.exp && typeof payload.exp === 'number') {
      return payload.exp * 1000 > Date.now() + 30000;
    }
    return true;
  } catch {
    return true;
  }
};

/**
 * Retrieves valid JWT token from tab/local storage if present.
 * Never falls back to hardcoded default credentials.
 */
export const ensureAuthToken = async (_forceRefresh = false): Promise<string | null> => {
  if (typeof localStorage === 'undefined') return null;

  const existing = getTabItem('ajalkar_token');
  if (existing && isTokenValid(existing)) {
    return existing;
  }
  return null;
};

// Attach Authorization Bearer token if present, auto-authenticating if needed
api.interceptors.request.use(async (config) => {
  try {
    if (typeof localStorage !== 'undefined') {
      let token = getTabItem('ajalkar_token');
      if (
        !isTokenValid(token) &&
        Date.now() >= backendCooldownUntil &&
        !config.url?.includes('/auth/login') &&
        !config.url?.includes('/auth/register') &&
        !config.url?.includes('/auth/forgot-password') &&
        !config.url?.includes('/actuator/')
      ) {
        token = await ensureAuthToken();
      }
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {}
  return config;
});

// Response interceptor: auto-recover from 401, handle 400, 402, 403, 500, 501, 503 gracefully
api.interceptors.response.use(
  (response) => {
    backendCooldownUntil = 0;
    if (wasBackendOffline) {
      wasBackendOffline = false;
    }
    return response;
  },
  async (error) => {
    const status = error?.response?.status;
    const data = error?.response?.data;
    const errCode = String(data?.error || '').toUpperCase();
    const msg = data?.message || error?.message || '';
    const isDeactivated =
      errCode === 'BRANCH_DEACTIVATED' ||
      errCode === 'BUSINESS_DEACTIVATED' ||
      errCode === 'ACCOUNT_DEACTIVATED' ||
      /deactivated|inactive|suspended/i.test(msg);
    const originalRequest = error?.config;
    const isAuthLoginReq = originalRequest?.url?.includes('/auth/login');

    // 1. HTTP 503 / 502 / 504 Auto-Recovery via single shared /actuator/health probe (prevents retry storms)
    if (
      (status === 503 || status === 502 || status === 504 || error.code === 'ECONNABORTED') &&
      originalRequest &&
      !originalRequest._retry503
    ) {
      originalRequest._retry503 = true;
      const recovered = await waitForBackendRecovery();
      if (recovered) {
        return api(originalRequest);
      }
    }

    // 2. HTTP 401 Auto-Recovery with Mutex
    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login')
    ) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = (async () => {
            try {
              if (typeof localStorage !== 'undefined') {
                localStorage.removeItem('ajalkar_token');
              }
              const freshToken = await ensureAuthToken(true);
              return freshToken;
            } finally {
              refreshPromise = null;
            }
          })();
        }
        const freshToken = await refreshPromise;
        if (freshToken && originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${freshToken}`;
          return api(originalRequest);
        }
      } catch (retryErr) {
        console.warn('[api] 401 auto-recovery retry failed:', retryErr);
      }
    }

    // 2. Friendly message categorization for robust UX
    if (status === 400) {
      if (data?.fieldErrors && typeof data.fieldErrors === 'object') {
        const details = Object.entries(data.fieldErrors).map(([f, m]) => `${f}: ${m}`).join(', ');
        error.userFriendlyMessage = `Invalid request: ${details}`;
      } else {
        error.userFriendlyMessage = msg || 'Invalid request details provided.';
      }
    } else if (status === 401) {
      error.userFriendlyMessage = isDeactivated
        ? (msg || 'Your branch or account has been suspended/deactivated. Contact your administrator.')
        : 'Session expired or unauthorized. Please log in again.';
      if (isDeactivated && !isAuthLoginReq && typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        removeTabItem('ajalkar_token');
        removeTabItem('ajalkar_user');
        removeTabItem('ajalkar_business');
        removeTabItem('ajalkar_selected_branch_id');
        window.location.href = '/login?deactivated=true';
      }
    } else if (status === 402) {
      error.userFriendlyMessage = msg || 'Subscription required or expired. Please renew your branch plan to continue.';
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ajalkar_subscription_required', { detail: { message: error.userFriendlyMessage } }));
      }
    } else if (status === 403) {
      error.userFriendlyMessage = isDeactivated
        ? (msg || 'Your branch or account has been suspended/deactivated. Contact your administrator.')
        : msg || 'Access denied: You do not have permissions for this action.';
      if (isDeactivated && !isAuthLoginReq && typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        removeTabItem('ajalkar_token');
        removeTabItem('ajalkar_user');
        removeTabItem('ajalkar_business');
        removeTabItem('ajalkar_selected_branch_id');
        window.location.href = '/login?deactivated=true';
      }
    } else if (status === 404) {
      error.userFriendlyMessage = msg || 'Requested item or resource was not found.';
    } else if (status === 409) {
      error.userFriendlyMessage = msg || 'Data conflict occurred: record already exists or is locked.';
    } else if (status === 500) {
      error.userFriendlyMessage = msg && !msg.toLowerCase().includes('internal server error')
        ? msg
        : 'An internal server error occurred. Operating with cached data.';
    } else if (status === 501) {
      error.userFriendlyMessage = msg || 'This feature is not implemented on the server yet.';
    } else if (status === 503) {
      error.userFriendlyMessage = 'Service is temporarily unavailable. Operating in offline/cached mode.';
    }

    if (error?.message === 'Network Error' || error?.code === 'ERR_NETWORK') {
      error.message = 'Network connection unavailable. Operating in offline/cached mode.';
      error.userFriendlyMessage = error.message;
    } else if (error.userFriendlyMessage) {
      error.message = error.userFriendlyMessage;
    }

    return Promise.reject(error);
  }
);

/**
 * Check backend connectivity status
 */
export const checkBackendHealth = async (): Promise<{ online: boolean; message: string; timestamp: string }> => {
  try {
    // Use /actuator/health — publicly accessible, no JWT required
    const res = await axios.get('/actuator/health', { timeout: 8000 });
    if (res.status === 200 && res.data?.status === 'UP') {
      return { online: true, message: 'Connected to Spring Boot backend', timestamp: new Date().toISOString() };
    }
    return { online: false, message: `Backend status: ${res.data?.status ?? res.status}`, timestamp: new Date().toISOString() };
  } catch (err: any) {
    return { online: false, message: err?.message || 'Backend offline', timestamp: new Date().toISOString() };
  }
};

export default api;
