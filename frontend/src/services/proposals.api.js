import { apiClient } from './apiClient.js';

export const proposalsApi = {
  list: (params) => apiClient.get('/proposals', { params }).then((r) => r.data),
  get: (id) => apiClient.get(`/proposals/${id}`).then((r) => r.data.data),
  create: (payload) => apiClient.post('/proposals', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.patch(`/proposals/${id}`, payload).then((r) => r.data.data),
  archive: (id, reason) =>
    apiClient.delete(`/proposals/${id}`, { data: { reason } }).then((r) => r.data.data),
  discardDraft: (id) => apiClient.delete(`/proposals/${id}/draft`).then((r) => r.data.data),
  restore: (id) => apiClient.post(`/proposals/${id}/restore`).then((r) => r.data.data),
  linkProperty: (id, payload) =>
    apiClient.post(`/proposals/${id}/properties`, payload).then((r) => r.data.data),
  unlinkProperty: (id, propertyId) =>
    apiClient.delete(`/proposals/${id}/properties/${propertyId}`).then((r) => r.data.data),
  documents: (id) => apiClient.get(`/proposals/${id}/documents`).then((r) => r.data.data),
  versions: (id) => apiClient.get(`/proposals/${id}/versions`).then((r) => r.data.data),
  activity: (id) => apiClient.get(`/proposals/${id}/activity`).then((r) => r.data.data),
  reports: (id) => apiClient.get(`/proposals/${id}/reports`).then((r) => r.data.data),
  revealKyc: (kycId, payload) =>
    apiClient.post(`/kyc/${kycId}/reveal`, payload).then((r) => r.data.data),
  searchPan: (pan) => apiClient.post('/kyc/search-pan', { pan }).then((r) => r.data.data),
};
