// src/pages/dashboard/components/mapIcons.js
// Cache SVG divIcon để marker Leaflet không tạo lại DOM mỗi lần nhận socket 10s
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

const STATUS_COLORS = {
  ok:      { fill: '#10b981', ring: '#059669', pulse: '#34d399', bg: '#ecfdf5' },
  warning: { fill: '#f59e0b', ring: '#d97706', pulse: '#fbbf24', bg: '#fffbeb' },
  danger:  { fill: '#ef4444', ring: '#dc2626', pulse: '#f87171', bg: '#fef2f2' },
};

const ICON_CACHE = new Map();

export const createTruckIcon = (status = 'ok', isSelected = false) => {
  const safeStatus = STATUS_COLORS[status] ? status : 'ok';
  const key = `${safeStatus}:${Boolean(isSelected)}`;
  if (ICON_CACHE.has(key)) return ICON_CACHE.get(key);

  const c = STATUS_COLORS[safeStatus];
  const size = isSelected ? 48 : 40;
  const half = size / 2;

  const pulseRing = safeStatus !== 'ok'
    ? `<circle cx="${half}" cy="${half}" r="${half - 2}" fill="none" stroke="${c.pulse}" stroke-width="2" opacity="0.6">
         <animate attributeName="r" from="${half - 6}" to="${half + 4}" dur="${safeStatus === 'danger' ? '1s' : '1.5s'}" repeatCount="indefinite"/>
         <animate attributeName="opacity" from="0.7" to="0" dur="${safeStatus === 'danger' ? '1s' : '1.5s'}" repeatCount="indefinite"/>
       </circle>`
    : '';

  const selectRing = isSelected
    ? `<circle cx="${half}" cy="${half}" r="${half - 3}" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="4 2" opacity="0.8">
         <animateTransform attributeName="transform" type="rotate" from="0 ${half} ${half}" to="360 ${half} ${half}" dur="8s" repeatCount="indefinite"/>
       </circle>`
    : '';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      ${pulseRing}
      ${selectRing}
      <circle cx="${half}" cy="${half}" r="${half - 6}" fill="${c.bg}" stroke="${c.ring}" stroke-width="2"/>
      <g transform="translate(${half - 8}, ${half - 7}) scale(0.66)">
        <rect x="1" y="6" width="16" height="11" rx="1.5" fill="${c.fill}" opacity="0.9"/>
        <rect x="17" y="9" width="7" height="8" rx="1" fill="${c.ring}" opacity="0.85"/>
        <circle cx="6" cy="18" r="2.5" fill="#334155" stroke="white" stroke-width="1"/>
        <circle cx="20" cy="18" r="2.5" fill="#334155" stroke="white" stroke-width="1"/>
        <rect x="18" y="10" width="3" height="3" rx="0.5" fill="#bfdbfe" opacity="0.9"/>
      </g>
      <circle cx="${size - 8}" cy="8" r="4" fill="${c.fill}" stroke="white" stroke-width="1.5"/>
    </svg>
  `;

  const icon = L.divIcon({
    html: svg,
    className: 'truck-marker-svg',
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half + 4],
  });
  ICON_CACHE.set(key, icon);
  return icon;
};

export const userLocationIcon = L.divIcon({
  html: `
    <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" fill="#3b82f6" opacity="0.15">
        <animate attributeName="r" from="6" to="12" dur="2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" from="0.3" to="0" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="12" cy="12" r="6" fill="#3b82f6" opacity="0.25"/>
      <circle cx="12" cy="12" r="4" fill="#3b82f6" stroke="white" stroke-width="2"/>
    </svg>
  `,
  className: 'user-location-svg',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export const routeOriginIcon = L.divIcon({
  html: `
    <svg width="34" height="40" viewBox="0 0 34 40" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 38 C17 38 30 24.5 30 15 A13 13 0 1 0 4 15 C4 24.5 17 38 17 38 Z" fill="#059669" stroke="white" stroke-width="2.5"/>
      <circle cx="17" cy="15" r="8" fill="white" opacity="0.95"/>
      <text x="17" y="18.5" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="11" fill="#059669">A</text>
    </svg>
  `,
  className: 'truck-marker-svg',
  iconSize: [34, 40],
  iconAnchor: [17, 38],
  popupAnchor: [0, -34],
});

export const routeDestIcon = L.divIcon({
  html: `
    <svg width="34" height="40" viewBox="0 0 34 40" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 38 C17 38 30 24.5 30 15 A13 13 0 1 0 4 15 C4 24.5 17 38 17 38 Z" fill="#dc2626" stroke="white" stroke-width="2.5"/>
      <circle cx="17" cy="15" r="8" fill="white" opacity="0.95"/>
      <text x="17" y="18.5" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="11" fill="#dc2626">B</text>
    </svg>
  `,
  className: 'truck-marker-svg',
  iconSize: [34, 40],
  iconAnchor: [17, 38],
  popupAnchor: [0, -34],
});

export const sharpTurnIcon = L.divIcon({
  html: `
    <svg width="22" height="22" viewBox="0 0 22 22" xmlns="http://www.w3.org/2000/svg">
      <circle cx="11" cy="11" r="9.5" fill="#fffbeb" stroke="#f59e0b" stroke-width="2"/>
      <text x="11" y="14.5" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="11" fill="#d97706">!</text>
    </svg>
  `,
  className: 'truck-marker-svg',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -10],
});

const CAUTION_STYLE_MAP = {
  slow: { bg: '#fff7ed', stroke: '#ea580c', fg: '#c2410c', text: '~' },
  narrow: { bg: '#f5f3ff', stroke: '#7c3aed', fg: '#6d28d9', text: 'H' },
  merge: { bg: '#f0f9ff', stroke: '#0284c7', fg: '#0369a1', text: 'Y' },
  uturn: { bg: '#fef2f2', stroke: '#dc2626', fg: '#b91c1c', text: 'U' },
  roundabout: { bg: '#fffbeb', stroke: '#d97706', fg: '#b45309', text: 'O' },
  sharp: { bg: '#fffbeb', stroke: '#f59e0b', fg: '#d97706', text: '!' },
};

const cautionIconCache = new Map();
export function createCautionIcon(kind = 'sharp') {
  const k = CAUTION_STYLE_MAP[kind] ? kind : 'sharp';
  if (cautionIconCache.has(k)) return cautionIconCache.get(k);
  const st = CAUTION_STYLE_MAP[k];
  const icon = L.divIcon({
    html: `
      <svg width="22" height="22" viewBox="0 0 22 22" xmlns="http://www.w3.org/2000/svg">
        <circle cx="11" cy="11" r="9.5" fill="${st.bg}" stroke="${st.stroke}" stroke-width="2"/>
        <text x="11" y="14.5" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="11" fill="${st.fg}">${st.text}</text>
      </svg>
    `,
    className: 'truck-marker-svg',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -10],
  });
  cautionIconCache.set(k, icon);
  return icon;
}

const ROAD_HAZARD_COLORS = {
  congestion: '#ea580c',
  accident: '#dc2626',
  flood: '#0284c7',
  construction: '#d97706',
  weight_limit: '#7c3aed',
};

const ROAD_HAZARD_CODE = {
  congestion: 'K',
  accident: '!',
  flood: '~',
  construction: 'T',
  weight_limit: 'C',
};

const roadHazardIconCache = new Map();
export function createRoadHazardIcon(severity = 'warning', category = 'congestion') {
  const cat = ROAD_HAZARD_COLORS[category] ? category : 'congestion';
  const sev = severity === 'danger' ? 'danger' : 'warning';
  const cacheKey = `${sev}:${cat}`;
  if (roadHazardIconCache.has(cacheKey)) return roadHazardIconCache.get(cacheKey);

  const color = ROAD_HAZARD_COLORS[cat];
  const glyph = ROAD_HAZARD_CODE[cat] || '!';
  const pulse =
    sev === 'danger'
      ? `<circle cx="18" cy="15" r="14" fill="none" stroke="${color}" stroke-width="2" opacity="0.45"><animate attributeName="r" from="10" to="17" dur="1.4s" repeatCount="indefinite"/><animate attributeName="opacity" from="0.65" to="0" dur="1.4s" repeatCount="indefinite"/></circle>`
      : '';

  const icon = L.divIcon({
    html: `
      <svg width="36" height="42" viewBox="0 0 36 42" xmlns="http://www.w3.org/2000/svg">
        ${pulse}
        <path d="M18 40 C18 40 31 26 31 15 A13 13 0 1 0 5 15 C5 26 18 40 18 40 Z" fill="${color}" stroke="#ffffff" stroke-width="2.5"/>
        <circle cx="18" cy="15" r="7.5" fill="#ffffff" opacity="0.95"/>
        <text x="18" y="18.5" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="900" font-size="11" fill="${color}">${glyph}</text>
      </svg>
    `,
    className: 'truck-marker-svg',
    iconSize: [36, 42],
    iconAnchor: [18, 40],
    popupAnchor: [0, -36],
  });
  roadHazardIconCache.set(cacheKey, icon);
  return icon;
}
