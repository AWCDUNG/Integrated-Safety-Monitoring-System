// src/stores/telemetryStore.js
// Kho dữ liệu cảm biến thời gian thực toàn cục (Zustand v5 + subscribeWithSelector).
// Một listener Socket.IO duy nhất nuôi toàn bộ ứng dụng — chỉ component theo dõi đúng deviceId thay đổi mới re-render.
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { onResetPersistentState } from '@/hooks/usePersistentState';

function toTimestampMs(record) {
  if (!record?.timestamp) return 0;
  const ms = new Date(record.timestamp).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export const useTelemetryStore = create(
  subscribeWithSelector((set) => ({
    ownerId: null,
    latestByDevice: {},
    lastEventAt: null,
    connected: false,

    syncOwner: (userId) =>
      set((state) => {
        const nextOwner = userId ?? null;
        if (state.ownerId === nextOwner) return state;
        return {
          ownerId: nextOwner,
          latestByDevice: {},
          lastEventAt: null,
        };
      }),

    ingestRecord: (record) => {
      if (!record?.deviceId) return;
      const deviceId = record.deviceId;
      const now = Date.now();
      set((state) => ({
        latestByDevice: {
          ...state.latestByDevice,
          [deviceId]: record,
        },
        lastEventAt: now,
      }));
    },

    // Nạp từ REST /device-data/all mà không ghi đè gói Socket.IO mới hơn
    hydrateMany: (records = []) => {
      if (!Array.isArray(records) || records.length === 0) return;
      set((state) => {
        let changed = false;
        const nextMap = { ...state.latestByDevice };

        for (const rec of records) {
          if (!rec?.deviceId) continue;
          const existing = nextMap[rec.deviceId];
          if (!existing) {
            nextMap[rec.deviceId] = rec;
            changed = true;
            continue;
          }
          // Chỉ thay nếu gói REST mới hơn (hoặc dữ liệu thật thay thế dữ liệu mẫu)
          const existingTs = toTimestampMs(existing);
          const incomingTs = toTimestampMs(rec);
          const upgradeFromSample = Boolean(existing.isSimulated) && !rec.isSimulated;
          if (upgradeFromSample || incomingTs > existingTs) {
            nextMap[rec.deviceId] = rec;
            changed = true;
          }
        }

        return changed ? { latestByDevice: nextMap } : state;
      });
    },

    setConnected: (connected) =>
      set((state) => (state.connected === connected ? state : { connected })),

    reset: () =>
      set({
        ownerId: null,
        latestByDevice: {},
        lastEventAt: null,
        connected: false,
      }),
  }))
);

onResetPersistentState(() => {
  useTelemetryStore.getState().reset();
});
