// src/api/alertApi.js
import client from './client';

export const alertApi = {
  // GET /api/alerts?status=&severity=&deviceId=&limit=
  getAlerts: (params = {}) => client.get('/alerts', { params }),

  // GET /api/alerts/summary → { status: 'success', data: { active, critical, acknowledged, resolved } }
  getSummary: () => client.get('/alerts/summary'),

  // PATCH /api/alerts/:id/acknowledge → { status: 'acknowledged' | 'resolved', note }
  updateStatus: (id, payload) => client.patch(`/alerts/${id}/acknowledge`, payload),

  // PATCH /api/alerts/acknowledge-all (Admin/Manager)
  acknowledgeAll: (deviceId = 'all') => client.patch('/alerts/acknowledge-all', { deviceId }),
};
