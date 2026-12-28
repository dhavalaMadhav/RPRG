import axios from 'axios';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0']);
const DEFAULT_TIMEOUT_MS = 35000;

export function resolveApiBaseUrl(rawUrl, { isProd = import.meta.env.PROD } = {}) {
  const value = String(rawUrl ?? '').trim().replace(/\/+$/, '');

  if (!value) {
    if (isProd) {
      throw new Error(
        'Configuration error: VITE_API_BASE_URL is required in production builds (set VITE_API_BASE_URL=/api/v1).'
      );
    }
    return '/api/v1';
  }

  if (value.startsWith('/')) {
    return value;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Configuration error: Invalid VITE_API_BASE_URL "${value}".`);
  }

  if (isProd && LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `Configuration error: Production build cannot target local host (${parsed.origin}).`
    );
  }

  return value.endsWith('/api/v1') ? value : `${value}/api/v1`;
}

const BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

function isCrossOriginApiCall() {
  if (typeof window === 'undefined' || !BASE_URL.startsWith('http')) return false;
  try {
    return new URL(BASE_URL).origin !== window.location.origin;
  } catch {
    return false;
  }
}

// In-memory CSRF token fallback for deployments where document.cookie cannot read the API domain cookie
let inMemoryCsrfToken = '';

export function setCsrfToken(token) {
  if (token) {
    inMemoryCsrfToken = token;
  }
}

export function clearCsrfToken() {
  inMemoryCsrfToken = '';
}

function readCsrfCookie() {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|; )rprg_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  if (!['get', 'head', 'options'].includes(method)) {
    const csrf = readCsrfCookie() || inMemoryCsrfToken;
    if (csrf) {
      config.headers['X-CSRF-Token'] = csrf;
    }
  }
  return config;
});

let refreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

    // Only log real connectivity/5xx failures — never log credentials or treat expected 401 checks as faults
    if (!error.response || status >= 500) {
      console.warn('[API]', {
        url: original.url || '',
        status: status || 'NETWORK_ERROR',
        code: error.code || code || 'UNKNOWN',
        crossOrigin: isCrossOriginApiCall(),
      });
    }

    if (
      status === 401 &&
      !original._retry &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/mfa') &&
      code !== 'ACCOUNT_DISABLED'
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(
              `${BASE_URL}/auth/refresh`,
              {},
              { withCredentials: true, timeout: DEFAULT_TIMEOUT_MS }
            )
            .then((res) => {
              if (res?.data?.data?.csrfToken) {
                setCsrfToken(res.data.data.csrfToken);
              }
              return res;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return apiClient(original);
      } catch (refreshErr) {
        clearCsrfToken();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('rprg:session-expired'));
        }
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

export function classifyApiError(err, fallback = 'An unexpected error occurred.') {
  const status = err?.response?.status;

  if (err?.response) {
    const apiMessage = err.response.data?.error?.message;
    if ([502, 503, 504].includes(status) && !apiMessage) {
      return {
        category: 'COLD_START_OR_UNAVAILABLE',
        message: 'The server is waking up or temporarily unavailable. Please wait a few seconds and try again.',
      };
    }
    return {
      category: status === 401 || status === 403 ? 'AUTH_ERROR' : 'HTTP_ERROR',
      message: apiMessage || err.message || fallback,
    };
  }

  if (err?.code === 'ECONNABORTED' || /timeout/i.test(String(err?.message || ''))) {
    return {
      category: 'TIMEOUT',
      message:
        'Request timed out while waiting for the backend server. If the server is starting up, please retry in a moment.',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      category: 'OFFLINE',
      message: 'You appear to be offline. Please check your internet connection and try again.',
    };
  }

  if (isCrossOriginApiCall()) {
    return {
      category: 'CORS_OR_NETWORK',
      message:
        'Unable to reach the API server (network or cross-origin policy error). Check deployment configuration or try again.',
    };
  }

  if (err?.code === 'ERR_NETWORK' || err?.message === 'Network Error') {
    return {
      category: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Please check your connection or retry shortly.',
    };
  }

  return {
    category: 'UNKNOWN',
    message: err?.message || fallback,
  };
}

export function extractApiError(err, fallback = 'An unexpected error occurred.') {
  return classifyApiError(err, fallback).message;
}
