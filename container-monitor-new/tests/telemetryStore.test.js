import { describe, it, expect, beforeEach } from 'vitest';
import { useTelemetryStore } from '../src/stores/telemetryStore.js';
import { queryClient, queryKeys } from '../src/lib/queryClient.js';
import { resetPersistentState } from '../src/hooks/usePersistentState.js';

describe('telemetryStore (Zustand) & queryClient (TanStack Query)', () => {
  beforeEach(() => {
    resetPersistentState();
  });

  it('ingestRecord cập nhật đúng từng thiết bị mà không làm đổi tham chiếu xe khác', () => {
    const store = useTelemetryStore.getState();
    const rec1 = { deviceId: 'EEE01', temperatureIndoor: 28.5, timestamp: '2026-12-28T10:00:00.000Z' };
    const rec2 = { deviceId: 'EEE02', temperatureIndoor: 25.0, timestamp: '2026-12-28T10:00:00.000Z' };

    store.ingestRecord(rec1);
    store.ingestRecord(rec2);
    const ref2Before = useTelemetryStore.getState().latestByDevice.EEE02;

    const rec1Next = { deviceId: 'EEE01', temperatureIndoor: 29.1, timestamp: '2026-12-28T10:00:03.000Z' };
    store.ingestRecord(rec1Next);

    const state = useTelemetryStore.getState();
    expect(state.latestByDevice.EEE01.temperatureIndoor).toBe(29.1);
    // Tham chiếu của EEE02 giữ nguyên để React.memo không re-render marker không đổi
    expect(state.latestByDevice.EEE02).toBe(ref2Before);
    expect(typeof state.lastEventAt).toBe('number');
  });

  it('hydrateMany không ghi đè bản ghi Socket.IO mới hơn nhưng vẫn nâng cấp từ mẫu RAM sang dữ liệu thật', () => {
    const store = useTelemetryStore.getState();
    store.ingestRecord({
      deviceId: 'EEE01',
      temperatureIndoor: 31.2,
      isSimulated: false,
      timestamp: '2026-12-28T10:05:00.000Z',
    });
    store.ingestRecord({
      deviceId: 'EEE02',
      temperatureIndoor: 24.0,
      isSimulated: true,
      timestamp: '2026-12-28T10:05:00.000Z',
    });

    store.hydrateMany([
      {
        deviceId: 'EEE01',
        temperatureIndoor: 27.0,
        isSimulated: false,
        timestamp: '2026-12-28T10:01:00.000Z', // cũ hơn Socket → phải giữ 31.2
      },
      {
        deviceId: 'EEE02',
        temperatureIndoor: 26.8,
        isSimulated: false,
        timestamp: '2026-12-28T10:04:00.000Z', // dữ liệu thật thay thế mẫu → phải nâng cấp
      },
      {
        deviceId: 'EEE03',
        temperatureIndoor: 30.0,
        isSimulated: true,
        timestamp: '2026-12-28T10:04:00.000Z',
      },
    ]);

    const map = useTelemetryStore.getState().latestByDevice;
    expect(map.EEE01.temperatureIndoor).toBe(31.2);
    expect(map.EEE02.temperatureIndoor).toBe(26.8);
    expect(map.EEE02.isSimulated).toBe(false);
    expect(map.EEE03.temperatureIndoor).toBe(30.0);
  });

  it('syncOwner và resetPersistentState xóa sạch dữ liệu khi đổi tài khoản / đăng xuất', () => {
    useTelemetryStore.getState().syncOwner('user-a');
    useTelemetryStore.getState().ingestRecord({ deviceId: 'EEE01', temperatureIndoor: 29 });
    queryClient.setQueryData(queryKeys.containers('fleet'), [{ code: 'EEE01' }]);

    expect(useTelemetryStore.getState().latestByDevice.EEE01).toBeTruthy();
    expect(queryClient.getQueryData(queryKeys.containers('fleet'))).toHaveLength(1);

    // Đổi tài khoản → xóa sạch telemetryStore
    useTelemetryStore.getState().syncOwner('user-b');
    expect(useTelemetryStore.getState().latestByDevice.EEE01).toBeUndefined();

    // Đăng xuất → resetPersistentState xóa sạch cả Zustand và TanStack Query
    useTelemetryStore.getState().ingestRecord({ deviceId: 'EEE01', temperatureIndoor: 30 });
    resetPersistentState();
    expect(useTelemetryStore.getState().latestByDevice.EEE01).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.containers('fleet'))).toBeUndefined();
  });
});
