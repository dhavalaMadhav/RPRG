import { apiClient } from './apiClient.js';

export const propertiesApi = {
  list: (params) => apiClient.get('/properties', { params }).then((r) => r.data),
  get: (id) => apiClient.get(`/properties/${id}`).then((r) => r.data.data),
  create: (payload) => apiClient.post('/properties', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.patch(`/properties/${id}`, payload).then((r) => r.data.data),
  updateLocation: (id, payload) =>
    apiClient.patch(`/properties/${id}/location`, payload).then((r) => r.data.data),
  archive: (id, reason) =>
    apiClient.delete(`/properties/${id}`, { data: { reason } }).then((r) => r.data.data),
  discardDraft: (id) => apiClient.delete(`/properties/${id}/draft`).then((r) => r.data.data),
  restore: (id) => apiClient.post(`/properties/${id}/restore`).then((r) => r.data.data),
  duplicateCheck: (payload) =>
    apiClient.post('/properties/duplicate-check', payload).then((r) => r.data.data),
  proposals: (id) => apiClient.get(`/properties/${id}/proposals`).then((r) => r.data.data),
  media: (id) => apiClient.get(`/properties/${id}/media`).then((r) => r.data.data),
  documents: (id) => apiClient.get(`/properties/${id}/documents`).then((r) => r.data.data),
  versions: (id) => apiClient.get(`/properties/${id}/versions`).then((r) => r.data.data),
  activity: (id) => apiClient.get(`/properties/${id}/activity`).then((r) => r.data.data),
  reports: (id) => apiClient.get(`/properties/${id}/reports`).then((r) => r.data.data),
};
