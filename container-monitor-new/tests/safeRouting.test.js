import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildRouteHazardPoints } from '../src/lib/roadHazardMeta.js';
import {
  HAZMAT_PRESETS,
  haversineKm,
  scoreAndEnrichRoute,
  isCleanParallelCorridor,
  computeSafeRoutes,
  fetchRawOsrmRoutes,
  enrichOsrmRoutes,
  searchPlacesVN,
} from '../src/lib/safeRouting.js';

function makeRawRoute({ distance = 12000, duration = 900, steps = [], coordinates = null } = {}) {
  const defaultCoords = [
    [106.7905, 10.7599],
    [106.78, 10.79],
    [106.76, 10.83],
    [106.7421, 10.8926],
  ];
  return {
    distance,
    duration,
    geometry: {
      coordinates: coordinates || defaultCoords,
    },
    legs: [
      {
        summary: steps.map((s) => s.name).filter(Boolean).join(', ') || 'Tuyến mặc định',
        steps,
      },
    ],
  };
}

describe('safeRouting.js — Động cơ định tuyến an toàn hàng nguy hiểm', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Tính đúng khoảng cách Haversine giữa hai điểm KCN/Cảng mẫu', () => {
    expect(haversineKm(10.7599, 106.7905, 10.7599, 106.7905)).toBeCloseTo(0, 5);
    const catLai = HAZMAT_PRESETS.find((p) => p.id === 'cat-lai');
    const songThan = HAZMAT_PRESETS.find((p) => p.id === 'song-than');
    const km = haversineKm(catLai.lat, catLai.lng, songThan.lat, songThan.lng);
    expect(km).toBeGreaterThan(12);
    expect(km).toBeLessThan(20);
  });

  it('Chấm điểm cao hơn cho tuyến trục chính/quốc lộ thoáng so với tuyến hẻm nhỏ & nhiều cua gắt', () => {
    const highwayRoute = makeRawRoute({
      distance: 15000,
      duration: 900,
      steps: [
        { ref: 'QL.1A', name: 'Xa lộ Hà Nội', distance: 12000, maneuver: { type: 'depart' } },
        { name: 'Quốc lộ 1K', distance: 3000, maneuver: { type: 'arrive' } },
      ],
    });

    const riskyRoute = makeRawRoute({
      distance: 12000,
      duration: 1300,
      steps: [
        { name: 'Hẻm 45', distance: 5000, maneuver: { type: 'turn', modifier: 'sharp left', location: [106.78, 10.79] } },
        { name: 'Ngõ nhỏ', distance: 4000, maneuver: { type: 'turn', modifier: 'sharp right', location: [106.77, 10.81] } },
        { name: 'Ngách 12', distance: 3000, maneuver: { type: 'uturn', modifier: 'uturn', location: [106.76, 10.82] } },
      ],
    });

    const scoredHighway = scoreAndEnrichRoute(highwayRoute, 0, [], true);
    const scoredRisky = scoreAndEnrichRoute(riskyRoute, 1, [], false);

    expect(scoredHighway.safetyScore).toBeGreaterThan(scoredRisky.safetyScore);
    expect(scoredHighway.highwayPct).toBe(100);
    expect(scoredHighway.riskLevel).toBe('low');
    expect(scoredRisky.sharpTurns).toBeGreaterThanOrEqual(3);
    expect(scoredRisky.cautionPoints.length).toBe(3);
  });

  it('Giảm mạnh điểm an toàn và cảnh báo khi tuyến đi sát sự cố nguy hiểm (<= 1.2 km)', () => {
    const route = makeRawRoute({
      steps: [{ ref: 'QL.51', name: 'Quốc lộ 51', distance: 12000, maneuver: { type: 'depart' } }],
    });
    const hazard = [{ lat: 10.7901, lng: 106.7801, level: 'danger', label: 'CONT-02 (Cháy)' }];

    const clean = scoreAndEnrichRoute(route, 0, []);
    const nearHazard = scoreAndEnrichRoute(route, 0, hazard);

    expect(nearHazard.safetyScore).toBeLessThan(clean.safetyScore);
    expect(nearHazard.riskLevel).toBe('high');
    expect(nearHazard.warnings.some((w) => w.includes('CONT-02'))).toBe(true);
  });

  it('Loại bỏ tuyến vòng lặp quay đầu giả tạo qua isCleanParallelCorridor', () => {
    const base = makeRawRoute({ distance: 10000 });
    const withUturn = makeRawRoute({
      distance: 11200,
      steps: [{ name: 'Đường vòng', distance: 1200, maneuver: { type: 'uturn', modifier: 'uturn' } }],
    });
    const loopBackCoords = Array.from({ length: 14 }, (_, i) =>
      i < 7 ? [106.70 + i * 0.01, 10.75] : [106.70 + (13 - i) * 0.01, 10.7502]
    );
    const geometricLoop = makeRawRoute({ distance: 11500, coordinates: loopBackCoords });

    expect(isCleanParallelCorridor(withUturn, base)).toBe(false);
    expect(isCleanParallelCorridor(geometricLoop, base)).toBe(false);

    const parallelCoords = Array.from({ length: 14 }, (_, i) => [106.70 + i * 0.015, 10.75]);
    const cleanCorridor = makeRawRoute({
      distance: 11500,
      coordinates: parallelCoords,
      steps: [{ ref: 'CT.01', name: 'Cao tốc', distance: 11500, maneuver: { type: 'depart' } }],
    });
    expect(isCleanParallelCorridor(cleanCorridor, base)).toBe(true);
  });

  it('computeSafeRoutes gắn đúng nhãn isShortest, isFastest, isSafest và trả fallback khi OSRM lỗi', async () => {
    const mockRoutes = [
      makeRawRoute({
        distance: 10000,
        duration: 1200,
        steps: [
          { name: 'Hẻm 8', distance: 6000, maneuver: { type: 'turn', modifier: 'sharp left', location: [106.78, 10.78] } },
          { name: 'Ngõ 2', distance: 4000, maneuver: { type: 'turn', modifier: 'sharp right', location: [106.77, 10.80] } },
        ],
      }),
      makeRawRoute({
        distance: 12500,
        duration: 780,
        steps: [{ ref: 'CT.01', name: 'Đại lộ Mai Chí Thọ', distance: 12500, maneuver: { type: 'depart' } }],
      }),
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ routes: mockRoutes }),
      }))
    );

    const origin = { lat: 10.7599, lng: 106.7905 };
    const dest = { lat: 10.8926, lng: 106.7421 };
    const result = await computeSafeRoutes(origin, dest);

    expect(result).toHaveLength(2);
    expect(result[0].isShortest).toBe(true);
    expect(result[1].isFastest).toBe(true);
    expect(result[1].isSafest).toBe(true);
    expect(result[1].recommended).toBe(true);
    expect(result[1].extraKm).toBe(2.5);

    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Network down'); }));
    const fallback = await computeSafeRoutes(origin, dest);
    expect(fallback).toHaveLength(1);
    expect(fallback[0].fallback).toBe(true);
    expect(fallback[0].isShortest).toBe(true);
    expect(fallback[0].isSafest).toBe(true);
  });

  it('searchPlacesVN ưu tiên preset Việt Nam ngay cả khi Nominatim offline', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    const matches = await searchPlacesVN('Cát Lái');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].isPreset).toBe(true);
    expect(matches[0].name).toContain('Cát Lái');
  });

  it('enrichOsrmRoutes chấm lại điểm theo hazardPoints trên RAM không cần gọi lại OSRM', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        routes: [
          makeRawRoute({
            distance: 10000,
            duration: 900,
            steps: [{ ref: 'QL.1A', name: 'QL1A', distance: 10000, maneuver: { type: 'depart' } }],
          }),
        ],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const origin = { lat: 10.7599, lng: 106.7905 };
    const dest = { lat: 10.8926, lng: 106.7421 };
    const raw = await fetchRawOsrmRoutes(origin, dest);
    const callsAfterFetch = fetchMock.mock.calls.length;
    expect(callsAfterFetch).toBeGreaterThanOrEqual(1);

    const calm = enrichOsrmRoutes(raw, origin, dest, []);
    const withHazard = enrichOsrmRoutes(raw, origin, dest, [{ lat: 10.79, lng: 106.78, level: 'danger', label: 'EEE01' }]);
    expect(fetchMock).toHaveBeenCalledTimes(callsAfterFetch);
    expect(withHazard[0].safetyScore).toBeLessThan(calm[0].safetyScore);
  });

  it('searchPlacesVN lọc bỏ các địa điểm lỗi tọa độ (NaN/không hợp lệ)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          { place_id: 1, name: 'Bad', display_name: 'Bad', lat: 'invalid', lon: '106.7' },
          { place_id: 2, name: 'Good', display_name: 'Good, TP.HCM', lat: '10.77', lon: '106.70' },
        ],
      }))
    );
    const matches = await searchPlacesVN('Địa điểm test');
    expect(matches).toHaveLength(1);
    expect(matches[0].name).toBe('Good');
  });

  it('Mức 1: phát hiện đoạn đi chậm (<22 km/h), ngõ hẹp, nhập làn và khung giờ cao điểm', () => {
    const raw = makeRawRoute({
      distance: 4500,
      duration: 1020,
      steps: [
        {
          name: 'Đường Cộng Hòa',
          distance: 1500,
          duration: 360, // ~15 km/h -> slow segment marker
          maneuver: { type: 'continue', modifier: 'straight', location: [106.795, 10.755] },
        },
        {
          name: 'Hẻm 125 Nguyễn Văn Linh',
          distance: 1200,
          duration: 270, // ~16 km/h -> narrow + slow (excluded from major road!)
          maneuver: { type: 'turn', modifier: 'right', location: [106.79, 10.76] },
        },
        {
          name: 'Đường dẫn Vành đai',
          distance: 900,
          duration: 180, // 18 km/h -> merge + slow
          maneuver: { type: 'merge', modifier: 'slight left', location: [106.78, 10.79] },
        },
        {
          name: 'Nút tách QL1A',
          distance: 900,
          duration: 210, // ~15.4 km/h -> merge + slow
          maneuver: { type: 'off ramp', modifier: 'right', location: [106.76, 10.83] },
        },
      ],
    });

    const rushRes = scoreAndEnrichRoute(raw, 0, [], false, {
      now: new Date('2026-12-18T08:00:00'),
    });
    expect(rushRes.slowPct).toBeGreaterThanOrEqual(90);
    expect(rushRes.narrowPct).toBeGreaterThan(20);
    expect(rushRes.mergeRamps).toBe(2);
    expect(rushRes.cautionPoints.some((c) => c.kind === 'slow')).toBe(true);
    expect(rushRes.cautionPoints.some((c) => c.kind === 'narrow')).toBe(true);
    expect(rushRes.cautionPoints.some((c) => c.kind === 'merge')).toBe(true);
    expect(rushRes.warnings.some((w) => w.includes('đi chậm') || w.includes('ùn ứ'))).toBe(true);
    expect(rushRes.warnings.some((w) => w.includes('giờ cao điểm'))).toBe(true);

    const nightRes = scoreAndEnrichRoute(raw, 0, [], false, {
      now: new Date('2026-12-18T02:00:00'),
    });
    expect(nightRes.warnings.some((w) => w.includes('giờ cao điểm'))).toBe(false);
  });

  it('Mức 2: sự cố giao thông cộng đồng (kẹt xe / tai nạn) làm giảm điểm an toàn và thêm cảnh báo', () => {
    const raw = makeRawRoute({
      distance: 10000,
      duration: 600,
      steps: [{ ref: 'QL.1A', name: 'QL1A', distance: 10000, duration: 600, maneuver: { type: 'depart' } }],
    });
    const baseline = scoreAndEnrichRoute(raw, 0, [], false, { now: new Date('2026-12-18T11:00:00') });
    const withRoadHazards = scoreAndEnrichRoute(
      raw,
      0,
      [
        {
          lat: 10.79,
          lng: 106.78,
          label: 'Kẹt xe nút giao An Phú',
          level: 'warning',
          source: 'road',
          category: 'congestion',
          radiusKm: 0.6,
        },
        {
          lat: 10.83,
          lng: 106.76,
          label: 'Tai nạn lật xe',
          level: 'danger',
          source: 'road',
          category: 'accident',
          radiusKm: 1.0,
        },
      ],
      false,
      { now: new Date('2026-12-18T11:00:00') }
    );

    expect(withRoadHazards.roadHazardCount).toBe(2);
    expect(withRoadHazards.safetyScore).toBeLessThan(baseline.safetyScore);
    expect(withRoadHazards.riskLevel).toBe('high');
    expect(withRoadHazards.warnings.some((w) => w.includes('Kẹt xe: Kẹt xe nút giao An Phú'))).toBe(true);
    expect(withRoadHazards.warnings.some((w) => w.includes('Tai nạn: Tai nạn lật xe'))).toBe(true);
  });

  it('buildRouteHazardPoints gom sự cố đường + xe cảnh báo, bỏ qua xe đang đỗ bình thường & xe đang chọn', () => {
    const pts = buildRouteHazardPoints({
      excludeDeviceId: 'EEE01',
      allDevicesData: [
        {
          container: { _id: 'c1', code: 'EEE01', deviceId: 'EEE01' },
          data: { latitude: 10.76, longitude: 106.79, flameDetected: true },
        },
        {
          container: { _id: 'c2', code: 'EEE02', deviceId: 'EEE02' },
          data: { latitude: 10.78, longitude: 106.78, speed: 0 }, // đỗ bình thường -> KHÔNG đưa vào hazard
        },
        {
          container: { _id: 'c3', code: 'EEE03', deviceId: 'EEE03' },
          data: { latitude: 10.8, longitude: 106.77, shockDetected: true },
        },
      ],
      roadHazards: [
        {
          _id: 'h1',
          category: 'flood',
          severity: 'danger',
          title: 'Ngập Nguyễn Hữu Cảnh',
          latitude: 10.79,
          longitude: 106.71,
          radiusKm: 0.8,
          status: 'active',
          expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        },
        {
          _id: 'h2',
          category: 'congestion',
          severity: 'warning',
          title: 'Đã hết hạn',
          latitude: 10.79,
          longitude: 106.72,
          status: 'active',
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        },
      ],
    });

    expect(pts).toHaveLength(2);
    expect(pts.find((p) => p.label === 'EEE03')).toMatchObject({ source: 'vehicle', level: 'danger' });
    expect(pts.find((p) => p.label === 'Ngập Nguyễn Hữu Cảnh')).toMatchObject({
      source: 'road',
      category: 'flood',
      level: 'danger',
    });
  });
});
