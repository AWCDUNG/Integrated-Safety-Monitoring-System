// File: src/config/db.js
// ★ Tối ưu hiệu suất: Connection Pool + Keep-Alive + Timeouts
// Connection Pool + Keep-Alive + Timeouts (tương thích MongoDB Atlas)
const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[MongoDB] MONGODB_URI chưa được thiết lập!');
    process.exit(1);
  }

  mongoose.connection.on('disconnected', () => console.warn('[MongoDB] 🔌 Mất kết nối'));
  mongoose.connection.on('reconnected', () => console.log('[MongoDB] 🔄 Đã kết nối lại'));
  mongoose.connection.on('error', (err) => console.error('[MongoDB] ❌', err.message));

  try {
    const conn = await mongoose.connect(uri, {
      maxPoolSize: 10,
      minPoolSize: 2,
      socketTimeoutMS: 30000,
      connectTimeoutMS: 15000,
      serverSelectionTimeoutMS: 15000,
    });
    console.log(`[MongoDB] ✅ ${conn.connection.host}/${conn.connection.name}`);
  } catch (error) {
    console.error(`[MongoDB] ❌ ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;