import { apiClient } from './apiClient.js';

export const mastersApi = {
  listAll: (params) => apiClient.get('/masters', { params }).then((r) => r.data.data),
  listByCategory: (category, params) =>
    apiClient.get(`/masters/${category}`, { params }).then((r) => r.data.data),
  create: (category, payload) =>
    apiClient.post(`/masters/${category}`, payload).then((r) => r.data.data),
  update: (category, id, payload) =>
    apiClient.patch(`/masters/${category}/${id}`, payload).then((r) => r.data.data),
  listLocations: (params) => apiClient.get('/masters/locations', { params }).then((r) => r.data.data),
  createLocation: (payload) => apiClient.post('/masters/locations', payload).then((r) => r.data.data),
  updateLocation: (id, payload) =>
    apiClient.patch(`/masters/locations/${id}`, payload).then((r) => r.data.data),
};

export const mediaApi = {
  initiate: (payload) => apiClient.post('/uploads/initiate', payload).then((r) => r.data.data),
  uploadPart: (uploadId, partNumber, chunkBlob, onUploadProgress) =>
    apiClient
      .post(`/uploads/${uploadId}/parts?partNumber=${partNumber}`, chunkBlob, {
        headers: { 'Content-Type': 'application/octet-stream' },
        timeout: 120000,
        onUploadProgress,
      })
      .then((r) => r.data.data),
  complete: (uploadId) => apiClient.post(`/uploads/${uploadId}/complete`).then((r) => r.data.data),
  abort: (uploadId) => apiClient.post(`/uploads/${uploadId}/abort`).then((r) => r.data.data),
  status: (uploadId) => apiClient.get(`/uploads/${uploadId}/status`).then((r) => r.data.data),
  archiveMedia: (id) => apiClient.delete(`/media/${id}`).then((r) => r.data.data),
  archiveDocument: (id) => apiClient.delete(`/documents/${id}`).then((r) => r.data.data),
  mediaAccessUrl: (id, variant = 'original') =>
    `${apiClient.defaults.baseURL}/media/${id}/access?variant=${variant}`,
  documentAccessUrl: (id) => `${apiClient.defaults.baseURL}/documents/${id}/access`,
};

export const reportsApi = {
  templates: () => apiClient.get('/report-templates').then((r) => r.data.data),
  list: (params) => apiClient.get('/reports', { params }).then((r) => r.data),
  get: (id) => apiClient.get(`/reports/${id}`).then((r) => r.data.data),
  preview: (payload) => apiClient.post('/reports/preview', payload).then((r) => r.data.data),
  generate: (payload) => apiClient.post('/reports/generate', payload).then((r) => r.data.data),
  downloadUrl: (id) => `${apiClient.defaults.baseURL}/reports/${id}/download`,
  exportFile: (payload) =>
    apiClient.post('/exports', payload, { responseType: 'blob' }),
};

export const searchApi = {
  search: (payload) => apiClient.post('/search', payload).then((r) => r.data.data),
};

export const dashboardApi = {
  summary: () => apiClient.get('/dashboard/summary').then((r) => r.data.data),
  trends: () => apiClient.get('/dashboard/trends').then((r) => r.data.data),
  attention: () => apiClient.get('/dashboard/attention').then((r) => r.data.data),
  activity: () => apiClient.get('/dashboard/activity').then((r) => r.data.data),
};

export const adminApi = {
  listUsers: (params) => apiClient.get('/users', { params }).then((r) => r.data),
  getUser: (id) => apiClient.get(`/users/${id}`).then((r) => r.data.data),
  createUser: (payload) => apiClient.post('/users', payload).then((r) => r.data.data),
  updateUser: (id, payload) => apiClient.patch(`/users/${id}`, payload).then((r) => r.data.data),
  deactivateUser: (id) => apiClient.post(`/users/${id}/deactivate`).then((r) => r.data.data),
  activateUser: (id) => apiClient.post(`/users/${id}/activate`).then((r) => r.data.data),
  revokeSessions: (id) => apiClient.post(`/users/${id}/revoke-sessions`).then((r) => r.data.data),
  resetMfa: (id) => apiClient.post(`/users/${id}/reset-mfa`).then((r) => r.data.data),
  listRoles: () => apiClient.get('/roles').then((r) => r.data.data),
  listPermissions: () => apiClient.get('/permissions').then((r) => r.data.data),
  listAuditLogs: (params) => apiClient.get('/audit-logs', { params }).then((r) => r.data),
  getAuditLog: (id) => apiClient.get(`/audit-logs/${id}`).then((r) => r.data.data),
  listArchived: () => apiClient.get('/archived').then((r) => r.data.data),
};

export const settingsApi = {
  getProfile: () => apiClient.get('/settings/profile').then((r) => r.data.data),
  updateProfile: (payload) => apiClient.patch('/settings/profile', payload).then((r) => r.data.data),
  getPreferences: () => apiClient.get('/settings/preferences').then((r) => r.data.data),
  updatePreferences: (payload) =>
    apiClient.patch('/settings/preferences', payload).then((r) => r.data.data),
  notifications: () => apiClient.get('/notifications').then((r) => r.data.data),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`).then((r) => r.data.data),
};
