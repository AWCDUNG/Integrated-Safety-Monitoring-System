// src/api/containerApi.js
import client from './client';

export const containerApi = {
  // GET /api/containers → Admin/Manager: danh sách tất cả container
  // Backend trả: { status: 'success', data: [container, ...] }
  getAllContainers: () => {
    return client.get('/containers');
  },

  // GET /api/containers/my → Driver: container được gán cho mình
  // Backend trả: { status: 'success', data: container }
  getMyContainer: () => {
    return client.get('/containers/my');
  },
};

export const deviceDataApi = {
  // GET /api/device-data/latest?deviceId=EEE01 → Dữ liệu cảm biến mới nhất
  getLatestData: (deviceId) => {
    return client.get('/device-data/latest', { params: { deviceId } });
  },

  // GET /api/device-data/history?deviceId=EEE01&limit=50 → Lịch sử cảm biến
  getHistoryData: (deviceId, limit = 50) => {
    return client.get('/device-data/history', { params: { deviceId, limit } });
  },

  // GET /api/device-data/all → Tất cả thiết bị (Admin/Manager)
  getAllDevicesLatest: () => {
    return client.get('/device-data/all');
  },
};
