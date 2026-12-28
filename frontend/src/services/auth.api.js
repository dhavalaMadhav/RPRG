import { apiClient, setCsrfToken, clearCsrfToken } from './apiClient.js';

export const authApi = {
  login: (payload) =>
    apiClient.post('/auth/login', payload).then((r) => {
      if (r.data?.data?.csrfToken) setCsrfToken(r.data.data.csrfToken);
      return r.data.data;
    }),
  /* MFA API helpers temporarily disabled for simple sign-in:
  setupMfa: (mfaChallengeToken) =>
    apiClient.post('/auth/mfa/setup', { mfaChallengeToken }).then((r) => r.data.data),
  verifyMfa: (payload) =>
    apiClient.post('/auth/mfa/verify', payload).then((r) => {
      if (r.data?.data?.csrfToken) setCsrfToken(r.data.data.csrfToken);
      return r.data.data;
    }),
  verifyRecovery: (payload) =>
    apiClient.post('/auth/mfa/recovery', payload).then((r) => {
      if (r.data?.data?.csrfToken) setCsrfToken(r.data.data.csrfToken);
      return r.data.data;
    }),
  stepUpMfa: (code) => apiClient.post('/auth/mfa/step-up', { code }).then((r) => r.data.data),
  regenerateRecoveryCodes: () => apiClient.post('/auth/mfa/recovery-codes').then((r) => r.data.data),
  */
  refresh: () =>
    apiClient.post('/auth/refresh').then((r) => {
      if (r.data?.data?.csrfToken) setCsrfToken(r.data.data.csrfToken);
      return r.data.data;
    }),
  logout: () =>
    apiClient.post('/auth/logout').then((r) => {
      clearCsrfToken();
      return r.data.data;
    }),
  logoutAll: () =>
    apiClient.post('/auth/logout-all').then((r) => {
      clearCsrfToken();
      return r.data.data;
    }),
  forgotPassword: (email) => apiClient.post('/auth/forgot-password', { email }).then((r) => r.data.data),
  resetPassword: (payload) => apiClient.post('/auth/reset-password', payload).then((r) => r.data.data),
  changePassword: (payload) => apiClient.post('/auth/change-password', payload).then((r) => r.data.data),
  me: () =>
    apiClient.get('/auth/me').then((r) => {
      if (r.data?.data?.csrfToken) setCsrfToken(r.data.data.csrfToken);
      return r.data.data;
    }),
  sessions: () => apiClient.get('/auth/sessions').then((r) => r.data.data),
  revokeSession: (id) => apiClient.delete(`/auth/sessions/${id}`).then((r) => r.data.data),
};
