// File: src/config/db.js
// ★ Tối ưu hiệu suất: Connection Pool + Keep-Alive + Timeouts
// Connection Pool + Keep-Alive + Timeouts (tương thích MongoDB Atlas)
const mongoose = require('mongoose');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('mongodb');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    log.error('MONGODB_URI_MISSING');
    process.exit(1);
  }

  mongoose.connection.on('disconnected', () => log.warn('mongodb_disconnected'));
  mongoose.connection.on('reconnected', () => log.info('mongodb_reconnected'));
  mongoose.connection.on('error', (err) => log.error({ err: err.message }, 'mongodb_error'));

  try {
    const conn = await mongoose.connect(uri, {
      maxPoolSize: 10,
      minPoolSize: 2,
      socketTimeoutMS: 30000,
      connectTimeoutMS: 15000,
      serverSelectionTimeoutMS: 15000,
    });
    log.info({ host: conn.connection.host, database: conn.connection.name }, 'mongodb_connected');
  } catch (error) {
    log.error({ err: error }, 'mongodb_connect_failed');
    process.exit(1);
  }
};

module.exports = connectDB;