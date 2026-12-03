// File: src/scripts/seedContainers.js
// Tạo 6 xe chở hàng chất độc (1 thật + 5 ảo) + 6 tài xế mẫu + gán tài xế
// Lệnh: node src/scripts/seedContainers.js

// Tạo 6 xe container (EEE01 thật + EEE02–06 ảo). Lệnh: node src/scripts/seedContainers.js
require('dotenv').config();
const mongoose = require('mongoose');
const Container = require('../models/container');

const CONTAINERS = [
  { code: 'EEE01', name: '#1', deviceId: 'EEE01', licensePlate: '30A-11536',  trackingNumber: '888888'   },
  { code: 'EEE02', name: '#2', deviceId: 'EEE02', licensePlate: '10A-12345',  trackingNumber: '30303030' },
  { code: 'EEE03', name: '#3', deviceId: 'EEE03', licensePlate: '10A-12346',  trackingNumber: '222222'   }, // ← sửa biển số, trùng EEE02
  { code: 'EEE04', name: '#4', deviceId: 'EEE04', licensePlate: '51A-12345',  trackingNumber: ''         },
  { code: 'EEE05', name: '#5', deviceId: 'EEE05', licensePlate: '10C-888.68', trackingNumber: ''         },
  { code: 'EEE06', name: '#6', deviceId: 'EEE06', licensePlate: '10C-888.88', trackingNumber: ''         },
];

const main = async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI chưa được thiết lập!');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('[Seed] Đã kết nối MongoDB\n');

  for (const c of CONTAINERS) {
    // $setOnInsert: xe đã tồn tại thì giữ nguyên (không ghi đè tài xế, biển số đã sửa tay)
    const r = await Container.updateOne(
      { code: c.code },
      { $setOnInsert: { ...c, assignedDriver: null, status: 'active' } },
      { upsert: true }
    );
    console.log(r.upsertedCount
      ? `[Seed] ✅ Xe ${c.code} (${c.licensePlate}) — chưa gán tài xế`
      : `[Seed] ⏩ Xe ${c.code} đã tồn tại`);
  }

  console.log(`\n[Seed] Hoàn tất: ${CONTAINERS.length} xe (EEE01 → EEE06)`);
};

main()
  .catch((err) => { console.error('[Seed] ❌ Lỗi:', err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());