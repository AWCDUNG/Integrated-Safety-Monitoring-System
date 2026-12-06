// File: src/scripts/backupMongoToS3.js
// Sao lưu toàn bộ dữ liệu MongoDB (trước mốc TTL 30 ngày của DeviceData) sang định dạng nén Gzip (.ndjson.gz)
// và đẩy trực tiếp lên AWS S3 bằng chữ ký chuẩn AWS Signature Version 4 (AWS4-HMAC-SHA256, mã hóa AES256)
// mà không cần cài thêm bất kỳ gói phụ thuộc bên thứ ba nào (giữ nguyên 0 lỗ hổng bảo mật).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const mongoose = require('mongoose');

const SKIP_COLLECTIONS = new Set(['otps']);

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function toAmzDate(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

function encodeS3Key(key) {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) =>
      encodeURIComponent(seg).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    )
    .join('/');
}

/**
 * Ký yêu cầu HTTP PUT chuẩn AWS Signature Version 4 (AWS4-HMAC-SHA256) cho dịch vụ Amazon S3
 */
function buildAwsSigV4Headers({
  method = 'PUT',
  bucket,
  region = 'ap-southeast-1',
  key,
  bodyBuffer,
  contentType = 'application/gzip',
  accessKeyId,
  secretAccessKey,
  sessionToken = '',
  now = new Date(),
}) {
  if (!bucket || !key || !accessKeyId || !secretAccessKey) {
    throw new Error('Thiếu thông tin cấu hình AWS S3 (bucket, key, accessKeyId, secretAccessKey)');
  }

  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const encodedKey = encodeS3Key(key);
  const canonicalUri = `/${encodedKey}`;
  const payloadHash = sha256Hex(bodyBuffer);
  const { amzDate, dateStamp } = toAmzDate(now);

  const rawHeaders = {
    'content-type': contentType,
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    'x-amz-server-side-encryption': 'AES256',
  };
  if (sessionToken) {
    rawHeaders['x-amz-security-token'] = sessionToken;
  }

  const sortedHeaderNames = Object.keys(rawHeaders).sort();
  const canonicalHeaders = sortedHeaderNames.map((k) => `${k}:${String(rawHeaders[k]).trim()}\n`).join('');
  const signedHeaders = sortedHeaderNames.join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      ...rawHeaders,
      Authorization: authorization,
      'Content-Length': String(bodyBuffer.length),
    },
    payloadHash,
    amzDate,
  };
}

/**
 * Chuyển đổi tài liệu BSON/MongoDB sang Extended JSON bảo toàn kiểu ObjectId & Date
 */
function serializeExtendedValue(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return { $date: val.toISOString() };
  if (val._bsontype === 'ObjectId' || (typeof val.toHexString === 'function' && String(val).length === 24)) {
    return { $oid: String(val) };
  }
  if (Buffer.isBuffer(val)) {
    return { $binary: { base64: val.toString('base64'), subType: '00' } };
  }
  if (Array.isArray(val)) return val.map(serializeExtendedValue);
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = serializeExtendedValue(v);
    }
    return out;
  }
  return val;
}

function serializeBackupRecord(collection, doc) {
  return JSON.stringify({
    collection,
    doc: serializeExtendedValue(doc),
  });
}

async function resolveAwsClockNow(region) {
  try {
    const res = await fetch(`https://s3.${region}.amazonaws.com`, { method: 'HEAD' });
    const serverDate = res.headers.get('date');
    if (serverDate) {
      const parsed = new Date(serverDate);
      if (!Number.isNaN(parsed.getTime()) && Math.abs(parsed.getTime() - Date.now()) > 60_000) {
        console.log(`[AWS Clock Sync] Đồng bộ mốc thời gian ký SigV4 theo giờ máy chủ AWS: ${parsed.toISOString()}`);
        return parsed;
      }
    }
  } catch {
    // Bỏ qua nếu không thể kiểm tra giờ trước
  }
  return new Date();
}

function pruneOldLocalBackups(dir, retentionDays) {
  if (!fs.existsSync(dir) || retentionDays <= 0) return 0;
  const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  let removed = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ndjson.gz')) continue;
    const fullPath = path.join(dir, entry.name);
    const stat = fs.statSync(fullPath);
    if (stat.mtimeMs < cutoffMs) {
      fs.unlinkSync(fullPath);
      removed++;
    }
  }
  return removed;
}

async function runBackup() {
  const mongoUri = process.env.BACKUP_MONGODB_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('Thiếu biến môi trường MONGODB_URI hoặc BACKUP_MONGODB_URI');
  }

  const backupDir = path.resolve(process.env.BACKUP_LOCAL_DIR || path.join(__dirname, '../../backups'));
  const retentionDays = Number(process.env.BACKUP_LOCAL_RETENTION_DAYS || 7);
  fs.mkdirSync(backupDir, { recursive: true });

  console.log('[Backup] Đang kết nối tới MongoDB...');
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  const dbName = db.databaseName;

  const now = new Date();
  const safeStamp = now.toISOString().replace(/[:.]/g, '-');
  const fileName = `${dbName}-${safeStamp}.ndjson.gz`;
  const localFilePath = path.join(backupDir, fileName);

  const collectionsInfo = await db.listCollections().toArray();
  const targetCollections = collectionsInfo
    .map((c) => c.name)
    .filter((name) => !name.startsWith('system.') && !SKIP_COLLECTIONS.has(name))
    .sort();

  const stats = [];
  let totalDocs = 0;

  async function* generateNdjsonLines() {
    yield JSON.stringify({
      meta: {
        database: dbName,
        createdAt: now.toISOString(),
        format: 'container-monitor-ejson-v1',
        collections: targetCollections,
      },
    }) + '\n';

    for (const colName of targetCollections) {
      let count = 0;
      const cursor = db.collection(colName).find({});
      for await (const doc of cursor) {
        count++;
        totalDocs++;
        yield serializeBackupRecord(colName, doc) + '\n';
      }
      stats.push({ collection: colName, documents: count });
      console.log(`[Backup]   ✓ ${colName}: ${count} bản ghi`);
    }
  }

  const gzip = zlib.createGzip({ level: zlib.constants.Z_BEST_COMPRESSION });
  const fileOut = fs.createWriteStream(localFilePath);
  await pipeline(Readable.from(generateNdjsonLines()), gzip, fileOut);

  await mongoose.disconnect();

  const compressedBuf = fs.readFileSync(localFilePath);
  const checksumSha256 = sha256Hex(compressedBuf);
  const sizeBytes = compressedBuf.length;
  const sizeKB = (sizeBytes / 1024).toFixed(2);

  console.log(`[Backup] Đã nén thành công: ${localFilePath} (${sizeKB} KB, ${totalDocs} bản ghi, SHA256=${checksumSha256.slice(0, 12)}...)`);

  const pruned = pruneOldLocalBackups(backupDir, retentionDays);
  if (pruned > 0) {
    console.log(`[Backup] Đã tự động dọn ${pruned} tệp sao lưu cục bộ cũ hơn ${retentionDays} ngày.`);
  }

  // Tải lên AWS S3 nếu có cấu hình khóa AWS
  const s3Bucket = (process.env.AWS_S3_BUCKET || '').trim();
  const awsRegion = (process.env.AWS_REGION || 'ap-southeast-1').trim();
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const sessionToken = (process.env.AWS_SESSION_TOKEN || '').trim();
  const s3Prefix = (process.env.AWS_S3_PREFIX || 'mongodb-backups').replace(/^\/+|\/+$/g, '');

  let s3Uri = null;
  if (s3Bucket && accessKeyId && secretAccessKey) {
    const signingNow = await resolveAwsClockNow(awsRegion);
    const yyyy = String(signingNow.getUTCFullYear());
    const mm = String(signingNow.getUTCMonth() + 1).padStart(2, '0');
    const s3Key = `${s3Prefix}/${yyyy}/${mm}/${fileName}`;

    const signed = buildAwsSigV4Headers({
      method: 'PUT',
      bucket: s3Bucket,
      region: awsRegion,
      key: s3Key,
      bodyBuffer: compressedBuf,
      accessKeyId,
      secretAccessKey,
      sessionToken,
      now: signingNow,
    });

    console.log(`[Backup -> AWS S3] Đang tải lên s3://${s3Bucket}/${s3Key} (${awsRegion}, AES256)...`);
    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: compressedBuf,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`AWS S3 trả về lỗi HTTP ${res.status}: ${errText.slice(0, 400)}`);
    }

    s3Uri = `s3://${s3Bucket}/${s3Key}`;
    console.log(`[Backup -> AWS S3] ✅ Hoàn tất tải lên AWS S3: ${s3Uri} (ETag: ${res.headers.get('etag') || 'ok'})`);
  } else {
    console.log('[Backup -> AWS S3] ℹ️ Chưa cấu hình AWS_S3_BUCKET / AWS_ACCESS_KEY_ID — giữ bản sao lưu nén tại ổ cứng cục bộ.');
  }

  const summary = {
    database: dbName,
    createdAt: now.toISOString(),
    fileName,
    sizeBytes,
    sizeKB: Number(sizeKB),
    totalDocs,
    checksumSha256,
    s3Uri,
    awsRegion: s3Uri ? awsRegion : null,
    collections: stats,
  };

  if (process.env.BACKUP_SUMMARY_JSON) {
    fs.writeFileSync(process.env.BACKUP_SUMMARY_JSON, JSON.stringify(summary, null, 2), 'utf8');
  }

  return summary;
}

if (require.main === module) {
  require('dotenv').config();
  runBackup().catch(async (err) => {
    console.error('[Backup] ❌ Lỗi sao lưu:', err.message);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
    process.exit(1);
  });
}

module.exports = {
  buildAwsSigV4Headers,
  encodeS3Key,
  serializeExtendedValue,
  serializeBackupRecord,
  runBackup,
};
