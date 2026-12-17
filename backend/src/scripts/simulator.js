// File: src/scripts/simulator.js
// Giả lập 5 thiết bị EEE gửi DỮ LIỆU THỐNG NHẤT qua 1 endpoint duy nhất
// Lệnh: node src/scripts/simulator.js
// Dùng Ctrl+C để dừng

// Giả lập 5 thiết bị EEE02–06 gửi dữ liệu chủ động qua POST /api/device-data (khi cần kiểm thử stream Socket.IO đa xe)
// Lệnh: node src/scripts/simulator.js   (Ctrl+C để dừng)
// Mặc định server đã tắt nhân bản EEE01 và tự cấp dữ liệu mẫu trên RAM cho EEE02–06 khi không chạy script này.
require('dotenv').config();
const axios = require('axios');

const SERVER = process.env.SIMULATOR_SERVER || `http://localhost:${process.env.PORT || 3000}`;
const API_KEY = process.env.DEVICE_API_KEY;
const INTERVAL = Number(process.env.SIMULATOR_INTERVAL_MS) || 10000;

const DEVICES = [
  { deviceId: 'EEE02', lat: 20.9605, lng: 105.7474, route: 'Hà Nội → Hưng Yên' },
  { deviceId: 'EEE03', lat: 10.7626, lng: 106.6602, route: 'TP.HCM → Long An' },
  { deviceId: 'EEE04', lat: 10.8231, lng: 106.6297, route: 'TP.HCM → Bình Dương' },
  { deviceId: 'EEE05', lat: 20.5635, lng: 105.5635, route: 'Hà Nam → Ninh Bình' },
  { deviceId: 'EEE06', lat: 21.8561, lng: 105.0609, route: 'Vĩnh Phúc → Phú Thọ' },
].map(d => ({ ...d, heading: Math.random() * Math.PI * 2, speed: 30 + Math.random() * 20, lastError: '' }));

const rand = (min, max) => Math.random() * (max - min) + min;
const randBool = (chance = 0.05) => Math.random() < chance;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const f = (n, d = 1) => parseFloat(n.toFixed(d));

// Xe chạy liên tục: tốc độ và hướng đổi từ từ, vị trí cập nhật theo tốc độ × 10s
function move(d) {
  d.speed = clamp(d.speed + rand(-8, 8), 0, 80);
  d.heading += rand(-0.3, 0.3);
  const km = (d.speed * (INTERVAL / 1000)) / 3600;
  const deg = km / 111;
  d.lat += Math.cos(d.heading) * deg;
  d.lng += (Math.sin(d.heading) * deg) / Math.cos((d.lat * Math.PI) / 180);
}

function generateData(d) {
  move(d);
  const isShock = randBool(0.08);
  const lpg = f(rand(0, 5));
  const co = f(rand(0, 3));
  const flame = randBool(0.03);

  return {
    deviceId: d.deviceId,
    temperatureIndoor: f(rand(22, 38)),
    humidity: f(rand(40, 85)),
    dewPoint: f(rand(15, 28)),

    lpgGas: lpg,
    mq2_ppm: f(rand(50, 500)),
    mq2_alert: lpg > 3 ? 'NGUY_HIEM' : lpg > 1.5 ? 'CANH_BAO' : 'BINH_THUONG',
    coGas: co,
    mq7_ppm: f(rand(0, 150)),
    mq7_danger: co > 2 ? 'NGUY_HIEM' : co > 1 ? 'CANH_BAO' : 'AN_TOAN',

    flameIntensity: flame ? f(rand(30, 80)) : f(rand(0, 5)),
    flameDetected: flame,
    fireRisk: flame ? 'CAO' : 'THAP',
    lightIntensity: f(rand(0, 100)),
    lightLeakDetected: randBool(0.05),

    roll: f(rand(-15, 15), 2),
    pitch: f(rand(-10, 10), 2),
    tiltAngle: f(rand(0, 20), 2),
    shockDetected: isShock,
    vibration: isShock || randBool(0.1),
    motionStatus: isShock ? 'VA_DAP' : rand(0, 1) > 0.3 ? 'ON_DINH' : 'RUNG_NHE',

    latitude: f(d.lat, 6),
    longitude: f(d.lng, 6),
    speed: f(d.speed),
    isValid: true,
  };
}

async function sendFor(d) {
  try {
    await axios.post(`${SERVER}/api/device-data`, generateData(d), {
      headers: API_KEY ? { 'X-API-Key': API_KEY } : {},
      timeout: 5000
    });
    d.lastError = '';
    process.stdout.write(`✅ ${d.deviceId}  `);
  } catch (err) {
    // Chỉ in chi tiết khi lỗi mới hoặc đổi lỗi, tránh spam log
    const msg = err.response
      ? `HTTP ${err.response.status}: ${err.response.data?.message || ''}`
      : err.code || err.message;
    if (msg !== d.lastError) {
      d.lastError = msg;
      process.stdout.write(`\n❌ ${d.deviceId}: ${msg}\n`);
    } else {
      process.stdout.write(`❌ ${d.deviceId}  `);
    }
  }
}

let timer = null;
let cycle = 0;

// setTimeout nối tiếp: chu kỳ sau chỉ bắt đầu khi chu kỳ trước xong → không chồng chéo
async function tick() {
  cycle++;
  process.stdout.write(`[${new Date().toLocaleTimeString('vi-VN')}] #${cycle}: `);
  await Promise.all(DEVICES.map(sendFor));
  console.log('');
  timer = setTimeout(tick, INTERVAL);
}

async function main() {
  console.log('\n=========================================');
  console.log('  🚛 SIMULATOR — XE CHỞ HÀNG CHẤT ĐỘC');
  console.log(`  Server:   ${SERVER}`);
  console.log(`  Devices:  ${DEVICES.map(d => d.deviceId).join(', ')}`);
  console.log(`  Interval: ${INTERVAL / 1000}s`);
  console.log('=========================================\n');

  if (!API_KEY) console.warn('[Simulator] ⚠️ DEVICE_API_KEY chưa đặt — chỉ chạy được khi server ở DEV mode\n');

  try {
    await axios.get(`${SERVER}/api/health`, { timeout: 3000 });
    console.log('[Simulator] ✅ Server đang hoạt động\n');
  } catch {
    console.error('[Simulator] ❌ Không thể kết nối server!');
    process.exit(1);
  }

  tick();
}

const stop = () => { clearTimeout(timer); console.log('\n[Simulator] Đã dừng.'); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

main();