// src/api/scheduleApi.js
import client from './client';

export const scheduleApi = {
  // GET /api/schedules
  getSchedules: (params = {}) => client.get('/schedules', { params }),

  // GET /api/schedules/active
  getActiveTrips: () => client.get('/schedules/active'),

  // PATCH /api/schedules/:id/status → planned | in_progress | completed | cancelled
  updateStatus: (id, status, notes) =>
    client.patch(`/schedules/${id}/status`, { status, ...(notes ? { notes } : {}) }),
};
