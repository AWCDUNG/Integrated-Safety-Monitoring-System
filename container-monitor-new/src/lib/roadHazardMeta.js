// src/lib/roadHazardMeta.js
// Danh mục & mô tả thống nhất cho các điểm cảnh báo sự cố giao thông (Mức 2)
import { isValidGpsCoord } from './gpsTrail';
import { getVehicleAlertInfo } from './thresholds';

export const ROAD_HAZARD_CATEGORIES = [
  {
    key: 'congestion',
    label: 'Kẹt xe / Ùn tắc',
    short: 'Kẹt xe',
    color: '#ea580c',
    tip: 'Lưu lượng dồn ứ hoặc kẹt cứng — cân nhắc chuyển sang tuyến thay thế.',
  },
  {
    key: 'accident',
    label: 'Tai nạn giao thông',
    short: 'Tai nạn',
    color: '#dc2626',
    tip: 'Đoạn đường đang có tai nạn cản trở — tránh đi qua vùng phong tỏa.',
  },
  {
    key: 'flood',
    label: 'Ngập nước / Đường xấu',
    short: 'Ngập nước',
    color: '#0284c7',
    tip: 'Mặt đường ngập nước hoặc trơn trượt nguy hiểm cho xe tải nặng.',
  },
  {
    key: 'construction',
    label: 'Đang thi công / Rào chắn',
    short: 'Thi công',
    color: '#d97706',
    tip: 'Mặt đường bị thu hẹp do công trường rào chắn, khó quay trở xe.',
  },
  {
    key: 'weight_limit',
    label: 'Cấm tải / Cầu yếu / Cấm giờ',
    short: 'Cấm tải',
    color: '#7c3aed',
    tip: 'Kiểm tra biển tải trọng / khung giờ cấm container trước khi rẽ vào.',
  },
];

export const ROAD_HAZARD_META = Object.fromEntries(
  ROAD_HAZARD_CATEGORIES.map((c) => [c.key, c])
);

export function buildRouteHazardPoints({
  allDevicesData = [],
  excludeDeviceId = null,
  excludeContainerId = null,
  thresholdValues = null,
  roadHazards = [],
} = {}) {
  const pts = [];
  for (const item of allDevicesData || []) {
    const c = item?.container;
    const d = item?.data;
    if (!c || !isValidGpsCoord(d?.latitude, d?.longitude)) continue;
    if (excludeContainerId && c._id === excludeContainerId) continue;
    if (excludeDeviceId && c.deviceId === excludeDeviceId) continue;
    const { level } = getVehicleAlertInfo(d, thresholdValues);
    if (level === 'danger' || level === 'warning') {
      pts.push({
        lat: d.latitude,
        lng: d.longitude,
        label: c.code || c.deviceId || 'Xe',
        level,
        source: 'vehicle',
      });
    }
  }
  const now = Date.now();
  for (const h of roadHazards || []) {
    if (!h || h.status === 'resolved') continue;
    if (h.expiresAt && new Date(h.expiresAt).getTime() <= now) continue;
    if (!isValidGpsCoord(h.latitude, h.longitude)) continue;
    pts.push({
      lat: h.latitude,
      lng: h.longitude,
      label: h.title || ROAD_HAZARD_META[h.category]?.short || 'Sự cố đường',
      level: h.severity === 'danger' ? 'danger' : 'warning',
      source: 'road',
      category: h.category || 'congestion',
      radiusKm: h.radiusKm,
    });
  }
  return pts;
}
