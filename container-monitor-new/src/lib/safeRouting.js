// src/lib/safeRouting.js
// Động cơ định tuyến kép: "Đường ngắn nhất (Chuẩn Google Maps)" & "Lộ trình ít nguy hiểm nhất (0–100)"
// Loại bỏ hoàn toàn hiện tượng đi vòng chữ U / rẽ ngang giả tạo trong nội đô

export const HAZMAT_PRESETS = [
  { id: 'cat-lai', label: 'Cảng Cát Lái (TP.HCM)', address: 'Cảng Cát Lái, TP. Thủ Đức, TP.HCM', lat: 10.7599, lng: 106.7905 },
  { id: 'song-than', label: 'KCN Sóng Thần (Bình Dương)', address: 'KCN Sóng Thần, Dĩ An, Bình Dương', lat: 10.8926, lng: 106.7421 },
  { id: 'bien-hoa', label: 'KCN Biên Hòa 2 (Đồng Nai)', address: 'KCN Biên Hòa 2, Biên Hòa, Đồng Nai', lat: 10.9228, lng: 106.8617 },
  { id: 'hiep-phuoc', label: 'KCN Hiệp Phước (Nhà Bè)', address: 'KCN Hiệp Phước, Nhà Bè, TP.HCM', lat: 10.6352, lng: 106.7486 },
  { id: 'hai-phong', label: 'Cảng Đình Vũ (Hải Phòng)', address: 'Cảng Đình Vũ, Hải An, Hải Phòng', lat: 20.8449, lng: 106.7623 },
  { id: 'yen-my', label: 'KCN Yên Mỹ II (Hưng Yên)', address: 'KCN Yên Mỹ II, Yên Mỹ, Hưng Yên', lat: 20.8883, lng: 106.0315 },
  { id: 'thang-long', label: 'KCN Bắc Thăng Long (Hà Nội)', address: 'KCN Bắc Thăng Long, Đông Anh, Hà Nội', lat: 21.1235, lng: 105.7745 },
  { id: 'dung-quat', label: 'Lọc dầu Dung Quất (Quảng Ngãi)', address: 'KKT Dung Quất, Bình Sơn, Quảng Ngãi', lat: 15.3885, lng: 108.7867 },
];

// Nhận diện trục đường chính, quốc lộ, cao tốc, đại lộ & trục xuyên tâm đô thị lớn tại Việt Nam
const MAJOR_ROAD_RE =
  /\b(CT\.?\s*\d*|QL\.?\s*\d+[A-Z]?|ĐCT|Quốc lộ|Cao tốc|Vành đai|Đại lộ|Xa lộ|Tỉnh lộ|ĐT\.?\s*\d+|TL\.?\s*\d+|AH\d+|Võ Văn Kiệt|Nguyễn Văn Linh|Mai Chí Thọ|Phạm Văn Đồng|Điện Biên Phủ|Cách Mạng Tháng Tám|Trần Hưng Đạo|Nguyễn Thị Minh Khai|Nam Kỳ Khởi Nghĩa|Hai Bà Trưng|Lý Thường Kiệt|Ba Tháng Hai|Trường Chinh|Cộng Hòa|Kinh Dương Vương|Nguyễn Văn Cừ|Võ Nguyên Giáp|Giải Phóng|Nguyễn Trãi|Khuất Duy Tiến|Phạm Hùng)\b/i;

const NARROW_ROAD_RE = /\b(Ngõ|Ngách|Hẻm|Kiệt|Đường nội bộ|Lối)\b/i;

/**
 * Khoảng cách đường chim bay Haversine (km)
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Tìm địa điểm tại Việt Nam qua OpenStreetMap Nominatim + khớp nhanh điểm KCN/Cảng mẫu
 */
export async function searchPlacesVN(query, signal) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const lower = q.toLowerCase();
  const presetMatches = HAZMAT_PRESETS.filter(
    (p) => p.label.toLowerCase().includes(lower) || p.address.toLowerCase().includes(lower)
  ).map((p) => ({
    id: `preset-${p.id}`,
    name: p.label,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    isPreset: true,
  }));

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      q
    )}&countrycodes=vn&limit=5&accept-language=vi`;
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return presetMatches;
    const items = await res.json();
    const apiMatches = (Array.isArray(items) ? items : [])
      .map((item) => {
        const parts = String(item.display_name || '').split(',').map((s) => s.trim());
        return {
          id: `osm-${item.place_id}`,
          name: item.name || parts[0] || q,
          address: parts.slice(0, 4).join(', '),
          lat: Number(item.lat),
          lng: Number(item.lon),
        };
      })
      .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
    return [...presetMatches, ...apiMatches].slice(0, 6);
  } catch {
    return presetMatches;
  }
}

/**
 * Dịch ngược tọa độ sang tên đường / khu vực tiếng Việt
 */
export async function reverseGeocodeVN(lat, lng) {
  const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=vi`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return fallback;
    const data = await res.json();
    if (!data?.display_name) return fallback;
    const parts = String(data.display_name)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !/^\d{5,6}$/.test(s) && s.toLowerCase() !== 'việt nam');
    return parts.slice(0, 3).join(', ') || fallback;
  } catch {
    return fallback;
  }
}

function formatStepInstruction(step) {
  const m = step.maneuver || {};
  const type = m.type || '';
  const mod = m.modifier || '';
  const road = [step.ref ? `[${step.ref}]` : '', step.name || ''].filter(Boolean).join(' ') || 'đường tiếp theo';

  if (type === 'depart') return `Xuất phát đi theo ${road}`;
  if (type === 'arrive') return 'Đến điểm đích';
  if (type === 'roundabout' || type === 'rotary') return `Vào vòng xuyến, ra tại ${road}`;
  if (type === 'uturn' || mod === 'uturn') return `Quay đầu xe vào ${road}`;
  if (mod === 'sharp left') return `Cua gấp sang trái vào ${road}`;
  if (mod === 'sharp right') return `Cua gấp sang phải vào ${road}`;
  if (mod === 'left') return `Rẽ trái vào ${road}`;
  if (mod === 'right') return `Rẽ phải vào ${road}`;
  if (mod === 'slight left') return `Chếch nhẹ trái vào ${road}`;
  if (mod === 'slight right') return `Chếch nhẹ phải vào ${road}`;
  if (type === 'merge') return `Nhập làn vào ${road}`;
  if (type === 'on ramp' || type === 'off ramp') return `Đi theo nhánh dẫn vào ${road}`;
  return `Đi thẳng theo ${road}`;
}

/**
 * Chấm điểm an toàn (0–100) cho một tuyến OSRM thực tế
 */
export function scoreAndEnrichRoute(rawRoute, idx, hazardPoints = [], isStandardPrimary = false) {
  const coords = (rawRoute.geometry?.coordinates || []).map((c) => [c[1], c[0]]);
  const totalMeters = Math.max(rawRoute.distance || 1, 1);
  const distanceKm = +(totalMeters / 1000).toFixed(1);
  const durationMin = Math.max(1, Math.round((rawRoute.duration || 60) / 60));

  let majorMeters = 0;
  let narrowMeters = 0;
  let sharpTurns = 0;
  let uTurns = 0;
  let roundabouts = 0;
  let junctionCount = 0;
  const cautionPoints = [];
  const stepList = [];
  const majorRoadNames = new Set();

  const allSteps = (rawRoute.legs || []).flatMap((leg) => leg.steps || []);
  for (const step of allSteps) {
    const dist = step.distance || 0;
    const roadText = `${step.ref || ''} ${step.name || ''} ${step.destinations || ''}`.trim();
    const m = step.maneuver || {};
    const type = m.type || '';
    const mod = m.modifier || '';

    // Đường tên tuổi lớn hoặc đoạn đường thẳng liên tục >= 550m được tính là trục chính đô thị
    if (MAJOR_ROAD_RE.test(roadText) || (step.name && !NARROW_ROAD_RE.test(roadText) && dist >= 550)) {
      majorMeters += dist;
      const cleanName = step.ref || step.name;
      if (cleanName && majorRoadNames.size < 3) majorRoadNames.add(cleanName);
    } else if (NARROW_ROAD_RE.test(roadText) || (!step.name && !step.ref && dist < 200)) {
      narrowMeters += dist;
    }

    const isSharp = mod === 'sharp left' || mod === 'sharp right';
    const isUturn = type === 'uturn' || mod === 'uturn';
    const isRoundabout = type === 'roundabout' || type === 'rotary';

    if (isSharp) sharpTurns += 1;
    if (isUturn) {
      uTurns += 1;
      sharpTurns += 1;
    }
    if (isRoundabout) roundabouts += 1;

    if (
      type &&
      type !== 'depart' &&
      type !== 'arrive' &&
      type !== 'new name' &&
      type !== 'notification' &&
      type !== 'continue'
    ) {
      junctionCount += 1;
    }

    if ((isSharp || isUturn || isRoundabout) && Array.isArray(m.location) && cautionPoints.length < 8) {
      cautionPoints.push({
        lat: m.location[1],
        lng: m.location[0],
        type: isUturn ? 'Quay đầu gấp' : isSharp ? 'Góc cua hẹp' : 'Vòng xuyến',
        detail: formatStepInstruction(step),
      });
    }

    if (dist >= 35 || type === 'depart' || type === 'arrive') {
      stepList.push({
        instruction: formatStepInstruction(step),
        distanceText: dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
        isRisky: isSharp || isUturn || isRoundabout,
        riskTag: isUturn ? 'Quay đầu' : isSharp ? 'Cua gấp' : isRoundabout ? 'Vòng xuyến' : '',
      });
    }
  }

  const highwayPct = Math.min(100, Math.round((majorMeters / totalMeters) * 100));
  const narrowPct = Math.min(100, Math.round((narrowMeters / totalMeters) * 100));
  const junctionsPer10Km = +((junctionCount / Math.max(distanceKm, 1)) * 10).toFixed(1);

  // Kiểm tra khoảng cách tới xe khác đang gặp sự cố trên bản đồ
  const nearAlerts = [];
  if (hazardPoints.length > 0 && coords.length > 0) {
    const stride = Math.max(1, Math.floor(coords.length / 45));
    for (const hp of hazardPoints) {
      let minDist = Infinity;
      for (let i = 0; i < coords.length; i += stride) {
        const d = haversineKm(coords[i][0], coords[i][1], hp.lat, hp.lng);
        if (d < minDist) minDist = d;
      }
      const thresholdKm = hp.level === 'danger' ? 1.2 : 0.6;
      if (minDist <= thresholdKm) {
        nearAlerts.push({ label: hp.label, distKm: +minDist.toFixed(2), level: hp.level });
      }
    }
  }

  // Công thức điểm an toàn cân bằng cho cả cao tốc liên tỉnh lẫn trục chính nội đô (0–100)
  const rawScore =
    86 +
    Math.min(10, Math.round(highwayPct * 0.12)) -
    Math.min(18, Math.round(narrowPct * 0.45)) -
    sharpTurns * 4 -
    uTurns * 5 -
    roundabouts * 2 -
    Math.max(0, (junctionsPer10Km - 8) * 0.9) -
    nearAlerts.reduce((sum, a) => sum + (a.level === 'danger' ? 22 : 10), 0);

  const safetyScore = Math.max(38, Math.min(98, Math.round(rawScore)));

  let riskLevel = 'low';
  let riskLabel = 'An toàn tốt';
  let color = '#10b981'; // Emerald
  if (nearAlerts.some((a) => a.level === 'danger') || safetyScore < 58) {
    riskLevel = 'high';
    riskLabel = 'Nhiều điểm rủi ro';
    color = '#ef4444'; // Rose
  } else if (safetyScore < 74) {
    riskLevel = 'medium';
    riskLabel = 'Cần chú ý cua / giao cắt';
    color = '#f59e0b'; // Amber
  }

  const pros = [];
  const warnings = [];

  if (highwayPct >= 50) {
    pros.push(`Đi theo trục đường chính (${highwayPct}% quãng đường)`);
  } else if (narrowPct <= 5) {
    pros.push('Không phải luồn lách qua hẻm / ngõ hẹp');
  }

  if (sharpTurns === 0) {
    pros.push('Đường thẳng mượt, không có cua gấp hay quay đầu');
  } else if (sharpTurns <= 2) {
    pros.push(`Ít góc cua gắt (${sharpTurns} điểm)`);
  } else {
    warnings.push(`Có ${sharpTurns} khúc cua hẹp / quay đầu — cần giảm tốc`);
  }

  if (roundabouts >= 3) {
    warnings.push(`Đi qua ${roundabouts} vòng xuyến`);
  }

  for (const na of nearAlerts) {
    warnings.push(`Đi gần điểm sự cố ${na.label} (${na.distKm} km)`);
  }

  const viaSummary =
    majorRoadNames.size > 0
      ? `Qua ${Array.from(majorRoadNames).join(' → ')}`
      : rawRoute.legs?.[0]?.summary
      ? `Qua ${rawRoute.legs[0].summary}`
      : `Tuyến đường #${idx + 1}`;

  return {
    id: `route-${idx}-${distanceKm}-${durationMin}`,
    coords,
    distanceKm,
    durationMin,
    safetyScore,
    riskLevel,
    riskLabel,
    color,
    highwayPct,
    sharpTurns,
    roundabouts,
    junctionsPer10Km,
    cautionPoints,
    pros,
    warnings,
    viaSummary,
    steps: stepList,
    isStandardPrimary,
    isShortest: false,
    isFastest: false,
    isSafest: false,
    recommended: false,
    extraKm: 0,
    extraMin: 0,
  };
}

async function queryOsrmDirect(origin, destination, signal) {
  const coordStr = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?alternatives=3&steps=true&continue_straight=false&overview=full&geometries=geojson`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('OSRM HTTP error');
  const json = await res.json();
  return Array.isArray(json.routes) ? json.routes : [];
}

async function queryOsrmVia(origin, via, destination, signal) {
  const coordStr = `${origin.lng},${origin.lat};${via.lng.toFixed(5)},${via.lat.toFixed(5)};${destination.lng},${destination.lat}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?alternatives=false&steps=true&continue_straight=true&overview=full&geometries=geojson`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const json = await res.json();
  return json.routes?.[0] || null;
}

/**
 * Kiểm tra nghiêm ngặt tuyến thăm dò có bị "rẽ ngang chạm điểm rồi quay lại đường cũ" (như vòng lặp công viên) hay không
 */
export function isCleanParallelCorridor(candidate, baseRoute) {
  if (!candidate || !baseRoute) return false;
  // Không dài quá 1.32 lần tuyến chuẩn và phải chênh tối thiểu 250m
  if (candidate.distance > baseRoute.distance * 1.32) return false;
  if (Math.abs(candidate.distance - baseRoute.distance) < 250) return false;

  const leg0Steps = candidate.legs?.[0]?.steps || [];
  const leg1Steps = candidate.legs?.[1]?.steps || [];

  // Không được phép có thao tác quay đầu (uturn) ở bất kỳ chặng nào
  const allSteps = [...leg0Steps, ...leg1Steps];
  if (allSteps.some((s) => s.maneuver?.type === 'uturn' || s.maneuver?.modifier === 'uturn')) {
    return false;
  }

  // Kiểm tra hình học: không có đoạn nào ở nửa đầu lại tiến sát < 220m với đoạn ở nửa sau (chống vòng chữ V / chữ U)
  const coords = candidate.geometry?.coordinates || [];
  if (coords.length >= 12) {
    const mid = Math.floor(coords.length / 2);
    const step = Math.max(1, Math.floor(coords.length / 40));
    for (let i = 2; i < mid - 3; i += step) {
      for (let j = mid + 3; j < coords.length - 2; j += step) {
        const dKm = haversineKm(coords[i][1], coords[i][0], coords[j][1], coords[j][0]);
        if (dKm < 0.22) return false;
      }
    }
  }

  return true;
}

function isDuplicateRoute(a, b) {
  const distDiff = Math.abs(a.distance - b.distance) / Math.max(a.distance, 1);
  const durDiff = Math.abs(a.duration - b.duration) / Math.max(a.duration, 1);
  return distDiff < 0.025 && durDiff < 0.03;
}

/**
 * Lấy dữ liệu tuyến thô từ OSRM (tách khỏi khâu chấm điểm để telemetry real-time không gây gọi lại OSRM)
 */
export async function fetchRawOsrmRoutes(origin, destination, signal) {
  if (!origin || !destination) return [];
  const crowKm = haversineKm(origin.lat, origin.lng, destination.lat, destination.lng);
  let rawRoutes;

  try {
    rawRoutes = await queryOsrmDirect(origin, destination, signal);

    // Chỉ thăm dò hành lang song song trên chặng >= 6 km khi OSRM mới trả về 1 đường,
    // và lọc bỏ 100% các tuyến rẽ ngang quay đầu giả tạo
    if (rawRoutes.length === 1 && crowKm >= 6 && crowKm <= 350) {
      const midLat = (origin.lat + destination.lat) / 2;
      const midLng = (origin.lng + destination.lng) / 2;
      const dLat = destination.lat - origin.lat;
      const dLng = destination.lng - origin.lng;
      const scale = 0.14;
      const offLat = Math.max(-0.16, Math.min(0.16, -dLng * scale));
      const offLng = Math.max(-0.16, Math.min(0.16, dLat * scale));

      const extra = await Promise.allSettled([
        queryOsrmVia(origin, { lat: midLat + offLat, lng: midLng + offLng }, destination, signal),
        queryOsrmVia(origin, { lat: midLat - offLat, lng: midLng - offLng }, destination, signal),
      ]);

      for (const item of extra) {
        if (item.status === 'fulfilled' && item.value) {
          const cand = item.value;
          if (
            isCleanParallelCorridor(cand, rawRoutes[0]) &&
            !rawRoutes.some((r) => isDuplicateRoute(r, cand))
          ) {
            rawRoutes.push(cand);
          }
        }
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    rawRoutes = [];
  }

  return rawRoutes.slice(0, 3);
}

/**
 * Chấm điểm & xếp hạng các tuyến OSRM thô với hazardPoints hiện tại (chạy tức thì trên RAM, không cần mạng)
 */
export function enrichOsrmRoutes(rawRoutes, origin, destination, hazardPoints = []) {
  if (!origin || !destination) return [];
  const crowKm = haversineKm(origin.lat, origin.lng, destination.lat, destination.lng);

  if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) {
    return [
      {
        id: 'route-fallback',
        coords: [
          [origin.lat, origin.lng],
          [destination.lat, destination.lng],
        ],
        distanceKm: +crowKm.toFixed(1),
        durationMin: Math.max(1, Math.round((crowKm / 45) * 60)),
        safetyScore: 75,
        riskLevel: 'low',
        riskLabel: 'Đường thẳng ước tính',
        color: '#1a73e8',
        highwayPct: 0,
        sharpTurns: 0,
        roundabouts: 0,
        junctionsPer10Km: 0,
        cautionPoints: [],
        pros: ['Hiển thị hướng trực tiếp khi máy chủ bản đồ đang bận'],
        warnings: [],
        viaSummary: 'Tuyến ước tính trực tiếp',
        steps: [],
        isStandardPrimary: true,
        isShortest: true,
        isFastest: true,
        isSafest: true,
        recommended: true,
        extraKm: 0,
        extraMin: 0,
        fallback: true,
      },
    ];
  }

  // Tuyến [0] của OSRM chính là tuyến điều hướng tiêu chuẩn giống Google Maps
  const enriched = rawRoutes
    .slice(0, 3)
    .map((r, i) => scoreAndEnrichRoute(r, i, hazardPoints, i === 0));

  // Xác định tuyến Ngắn nhất, Nhanh nhất và An toàn nhất
  const minKm = Math.min(...enriched.map((r) => r.distanceKm));
  const minDur = Math.min(...enriched.map((r) => r.durationMin));

  let shortestMarked = false;

  for (const r of enriched) {
    r.extraKm = +(r.distanceKm - minKm).toFixed(1);
    r.extraMin = r.durationMin - minDur;
    if (!shortestMarked && r.distanceKm === minKm) {
      r.isShortest = true;
      shortestMarked = true;
    }
    if (r.durationMin === minDur) {
      r.isFastest = true;
    }
  }

  // Chọn tuyến An toàn nhất (nếu bằng điểm thì ưu tiên ngắn hơn)
  const safestCandidate = [...enriched].sort((a, b) => {
    if (b.safetyScore !== a.safetyScore) return b.safetyScore - a.safetyScore;
    return a.distanceKm - b.distanceKm;
  })[0];

  if (safestCandidate) {
    safestCandidate.isSafest = true;
    safestCandidate.recommended = true;
  }

  return enriched;
}

/**
 * Tính toán danh sách lộ trình từ Điểm xuất phát (origin) -> Điểm cuối (destination):
 * - Luôn giữ nguyên tuyến chuẩn trực tiếp như Google Maps (Ngắn nhất / Nhanh nhất)
 * - Bổ sung các tuyến thay thế thực sự độc lập (không vòng vèo giả tạo) và gắn nhãn rõ ràng:
 *   `isShortest` (Đường ngắn nhất), `isFastest` (Nhanh nhất), `isSafest` (Ít nguy hiểm nhất)
 */
export async function computeSafeRoutes(origin, destination, hazardPoints = [], options = {}) {
  if (!origin || !destination) return [];
  const rawRoutes = await fetchRawOsrmRoutes(origin, destination, options?.signal);
  return enrichOsrmRoutes(rawRoutes, origin, destination, hazardPoints);
}
