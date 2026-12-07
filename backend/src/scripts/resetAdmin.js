// File: src/scripts/resetAdmin.js
// Lệnh: node src/scripts/resetAdmin.js [mat_khau_moi]
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const Role = require('../models/role');

const BCRYPT_COST = 12;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@container.local').toLowerCase().trim();
const newPassword = process.argv[2] || process.env.ADMIN_PASSWORD || 'Admin@123456';

async function resetAdmin() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI chưa được thiết lập trong .env');

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('[ResetAdmin] Đã kết nối MongoDB');

  let adminRole = await Role.findOne({ name: 'Admin' });
  if (!adminRole) {
    adminRole = await Role.create({ name: 'Admin', description: 'Quản trị viên hệ thống - Toàn quyền' });
    console.log('[ResetAdmin] Đã tạo role Admin');
  }

  const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_COST);

  const user = await User.findOneAndUpdate(
    { email: ADMIN_EMAIL },
    {
      name: process.env.ADMIN_NAME || 'System Admin',
      password: hashedPassword,
      role: adminRole._id,
      isActive: true
    },
    { upsert: true, returnDocument: 'after' }
  );

  console.log(`[ResetAdmin] ✅ Đã cập nhật tài khoản Admin thành công:`);
  console.log(`  - Email:    ${user.email}`);
  console.log(`  - Password: ${newPassword}`);
  console.log(`  - Role:     Admin`);
}

resetAdmin()
  .catch((err) => {
    console.error('[ResetAdmin] ❌ Lỗi:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
