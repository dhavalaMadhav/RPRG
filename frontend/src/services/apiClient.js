import axios from 'axios';

export function resolveApiBaseUrl(rawUrl) {
  const value = String(rawUrl || '/api/v1').trim().replace(/\/+$/, '');
  if (!value) return '/api/v1';
  if (value.startsWith('/')) return value;
  return value.endsWith('/api/v1') ? value : `${value}/api/v1`;
}

const BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

// In-memory CSRF token fallback for cross-origin deployments where document.cookie cannot read the API domain cookie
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
  const match = document.cookie.match(/(?:^|; )rprg_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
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
    const original = error.config;
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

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
            .post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true })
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
        window.dispatchEvent(new CustomEvent('rprg:session-expired'));
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'An unexpected error occurred.') {
  return (
    err?.response?.data?.error?.message ||
    err?.message ||
    fallback
  );
}
