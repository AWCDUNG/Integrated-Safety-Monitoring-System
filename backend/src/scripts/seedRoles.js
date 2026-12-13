// File: src/scripts/seedRoles.js
// Chạy 1 lần duy nhất để tạo các Role + tài khoản Admin mặc định
// Lệnh: node src/scripts/seedRoles.js

// Tạo Role + tài khoản Admin. Lệnh: node src/scripts/seedRoles.js
// Admin lấy từ .env: ADMIN_EMAIL, ADMIN_PASSWORD (production bắt buộc có ADMIN_PASSWORD)
const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Role = require('../models/role');
const User = require('../models/user');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('seedRoles');

const isProd = process.env.NODE_ENV === 'production';
const BCRYPT_COST = 12;

const ROLES = [
  { name: 'Admin', description: 'Quản trị viên cao nhất - Toàn quyền điều hành hệ thống' },
  { name: 'Driver', description: 'Tài xế - Xem dữ liệu container & chuyến hàng mình phụ trách' },
  { name: 'Guest', description: 'Khách tham quan - Xem trực tuyến bản đồ, cảm biến & nhắn tin hỗ trợ (Chỉ đọc)' }
];

const DEMO_GUEST_EMAIL = 'guest@container.local';
const DEMO_GUEST_NAME = 'Khách tham quan';

async function migrateLegacyManagerAndSeedGuest() {
  const guestRole = await Role.findOne({ name: 'Guest' }).select('_id').lean();
  if (!guestRole) return;

  const legacyManager = await Role.findOne({ name: 'Manager' }).select('_id').lean();
  if (legacyManager) {
    const res = await User.updateMany({ role: legacyManager._id }, { $set: { role: guestRole._id } });
    await Role.deleteOne({ _id: legacyManager._id });
    if (res.modifiedCount > 0) {
      log.info({ modifiedCount: res.modifiedCount }, 'migrated_legacy_manager_to_guest');
    }
  }

  if (!(await User.exists({ email: DEMO_GUEST_EMAIL }))) {
    const randomPw = crypto.randomBytes(24).toString('base64url');
    await User.create({
      name: DEMO_GUEST_NAME,
      email: DEMO_GUEST_EMAIL,
      password: await bcrypt.hash(randomPw, BCRYPT_COST),
      role: guestRole._id,
      isActive: true
    });
    log.info({ email: DEMO_GUEST_EMAIL }, 'seeded_demo_guest');
  }
}

const ADMIN_NAME = process.env.ADMIN_NAME || 'System Admin';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@container.local').toLowerCase().trim();

const main = async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI chưa được thiết lập!');

  let password = process.env.ADMIN_PASSWORD;
  let generated = false;
  if (!password) {
    if (isProd) throw new Error('Production: bắt buộc đặt ADMIN_PASSWORD trong .env');
    password = crypto.randomBytes(12).toString('base64url'); // 16 ký tự
    generated = true;
  }
  if (password.length < 8 || password.length > 72) {
    throw new Error('ADMIN_PASSWORD phải 8–72 ký tự');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('[Seed] Đã kết nối MongoDB');

  // ===== ROLES (idempotent) =====
  for (const role of ROLES) {
    const r = await Role.updateOne({ name: role.name }, { $set: { description: role.description } }, { upsert: true });
    console.log(r.upsertedCount ? `[Seed] ✅ Đã tạo Role: ${role.name}` : `[Seed] ⏩ Role "${role.name}" đã sẵn sàng`);
  }
  await migrateLegacyManagerAndSeedGuest();

  // ===== ADMIN =====
  if (await User.exists({ email: ADMIN_EMAIL })) {
    console.log(`[Seed] ⏩ Admin ${ADMIN_EMAIL} đã tồn tại, bỏ qua.`);
    return;
  }

  const adminRole = await Role.findOne({ name: 'Admin' }).select('_id').lean();
  await User.create({
    name: ADMIN_NAME,
    email: ADMIN_EMAIL,
    password: await bcrypt.hash(password, BCRYPT_COST),
    role: adminRole._id
  });
  console.log(`[Seed] ✅ Đã tạo Admin: ${ADMIN_EMAIL}`);

  // Chỉ in mật khẩu khi do script tự sinh (dev) — hiện đúng 1 lần
  if (generated) console.log(`[Seed] 🔑 Mật khẩu tạm (lưu lại, sẽ không hiện lần nữa): ${password}`);
};

const seedRolesAndAdmin = async () => {
  try {
    for (const role of ROLES) {
      await Role.updateOne({ name: role.name }, { $set: { description: role.description } }, { upsert: true });
    }
    await migrateLegacyManagerAndSeedGuest();

    if (await User.exists({ email: ADMIN_EMAIL })) return;

    let password = process.env.ADMIN_PASSWORD;
    if (!password) {
      if (isProd) {
        log.warn('seed_admin_password_missing_prod');
        return;
      }
      password = 'Admin@123456';
    }
    if (password.length < 8 || password.length > 72) {
      log.warn('seed_admin_password_invalid_length');
      return;
    }

    const adminRole = await Role.findOne({ name: 'Admin' }).select('_id').lean();
    if (adminRole) {
      await User.create({
        name: ADMIN_NAME,
        email: ADMIN_EMAIL,
        password: await bcrypt.hash(password, BCRYPT_COST),
        role: adminRole._id
      });
      log.info({ email: ADMIN_EMAIL }, 'seeded_default_admin');
    }
  } catch (err) {
    log.warn({ err: err.message }, 'seed_roles_admin_failed');
  }
};

if (require.main === module) {
  require('dotenv').config();
  main()
    .catch((err) => { console.error('[Seed] ❌ Lỗi:', err.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}

module.exports = { seedRolesAndAdmin, ROLES, DEMO_GUEST_EMAIL };