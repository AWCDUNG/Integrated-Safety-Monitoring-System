// File: src/controllers/uploadCtrl.js
// Upload tệp đính kèm cho Chat (kiểm tra magic bytes, giới hạn 5MB, không cần multer ngoài)
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { createModuleLogger } = require('../utils/logger');

const log = createModuleLogger('uploadCtrl');

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const SAFE_SERVE_RE = /^[a-f0-9-]{36}\.(png|jpg|jpeg|gif|webp|pdf|txt|csv)$/i;

const EXT_TO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
};

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });

function detectFileType(buf, originalName = '') {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: '.png', mimeType: 'image/png', msgType: 'image' };
  }
  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg', msgType: 'image' };
  }
  // GIF: GIF87a | GIF89a
  if (buf.length >= 6 && (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a')) {
    return { ext: '.gif', mimeType: 'image/gif', msgType: 'image' };
  }
  // WebP: RIFF....WEBP
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: '.webp', mimeType: 'image/webp', msgType: 'image' };
  }
  // PDF: %PDF-
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: '.pdf', mimeType: 'application/pdf', msgType: 'file' };
  }

  // Plain text / CSV (chỉ nhận nếu không chứa NUL byte và không giả dạng HTML/SVG/XML)
  const reqExt = path.extname(String(originalName || '')).toLowerCase();
  if ((reqExt === '.txt' || reqExt === '.csv') && !buf.includes(0x00)) {
    const sample = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').trim().toLowerCase();
    if (sample.startsWith('<html') || sample.startsWith('<!doctype') || sample.startsWith('<svg') || sample.includes('<script')) {
      return null;
    }
    return {
      ext: reqExt,
      mimeType: reqExt === '.csv' ? 'text/csv' : 'text/plain',
      msgType: 'file',
    };
  }

  return null;
}

exports.uploadFile = async (req, res) => {
  try {
    let buffer = null;
    let rawName = 'attachment';

    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
      const hdrName = req.get('x-file-name');
      if (hdrName) {
        try {
          rawName = decodeURIComponent(hdrName);
        } catch {
          rawName = hdrName;
        }
      }
    } else if (req.body && typeof req.body.dataBase64 === 'string') {
      const b64 = req.body.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
      if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) {
        return fail(res, 400, 'Dữ liệu file base64 không hợp lệ!');
      }
      buffer = Buffer.from(b64, 'base64');
      if (typeof req.body.fileName === 'string' && req.body.fileName.trim()) {
        rawName = req.body.fileName.trim();
      }
    }

    if (!buffer || buffer.length === 0) {
      return fail(res, 400, 'Không có dữ liệu tệp tải lên!');
    }
    if (buffer.length > MAX_BYTES) {
      return fail(res, 400, 'Dung lượng tệp tối đa 5 MB!');
    }

    const detected = detectFileType(buffer, rawName);
    if (!detected) {
      return fail(res, 400, 'Chỉ hỗ trợ ảnh (PNG, JPG, GIF, WebP), PDF, TXT hoặc CSV hợp lệ!');
    }

    const baseName = path.basename(String(rawName || 'file')).replace(/[\r\n\0]/g, '').slice(0, 180) || `file${detected.ext}`;
    const storedName = `${crypto.randomUUID()}${detected.ext}`;

    await fsp.mkdir(UPLOAD_DIR, { recursive: true });
    await fsp.writeFile(path.join(UPLOAD_DIR, storedName), buffer);

    res.status(201).json({
      status: 'success',
      data: {
        originalName: baseName,
        url: `/api/uploads/${storedName}`,
        size: buffer.length,
        mimeType: detected.mimeType,
        msgType: detected.msgType,
      },
    });
  } catch (error) {
    log.error({ err: error }, 'upload_file_error');
    return fail(res, 500, 'Lỗi tải tệp lên server');
  }
};

exports.serveFile = (req, res) => {
  const { filename } = req.params;
  if (!filename || !SAFE_SERVE_RE.test(filename)) {
    return fail(res, 400, 'Tên tệp không hợp lệ!');
  }

  const filePath = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return fail(res, 404, 'Không tìm thấy tệp!');
  }

  const ext = path.extname(filename).toLowerCase();
  const mime = EXT_TO_MIME[ext] || 'application/octet-stream';
  const isInline = ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.setHeader('Content-Disposition', `${isInline ? 'inline' : 'attachment'}; filename="${filename}"`);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  return res.sendFile(filePath);
};
