// scripts/genFallbackCert.mjs
// Tạo chứng chỉ X.509v3 Self-Signed dự phòng bằng node:crypto thuần (không cần cài đặt gói/binary ngoài)
// Khi triển khai thực tế trên VPS, chỉ cần mount chứng chỉ Let's Encrypt / Cloudflare vào /etc/nginx/certs/ là hệ thống tự ưu tiên dùng chứng chỉ thật.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] || path.resolve('fallback-certs');

function derLength(len) {
  if (len < 0x80) return Buffer.from([len]);
  const bytes = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function tlv(tag, content) {
  return Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
}

const seq = (...items) => tlv(0x30, Buffer.concat(items));
const set = (...items) => tlv(0x31, Buffer.concat(items));
const oid = (bytes) => tlv(0x06, Buffer.from(bytes));
const utf8 = (str) => tlv(0x0c, Buffer.from(str, 'utf8'));
const octets = (buf) => tlv(0x04, buf);

function derInt(buf) {
  let b = Buffer.isBuffer(buf) ? buf : Buffer.from([buf]);
  while (b.length > 1 && b[0] === 0x00 && (b[1] & 0x80) === 0) b = b.subarray(1);
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0x00]), b]);
  return tlv(0x02, b);
}

function generalizedTime(date) {
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const s =
    pad(date.getUTCFullYear(), 4) +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z';
  return tlv(0x18, Buffer.from(s, 'ascii'));
}

// Tạo cặp khóa RSA 2048-bit
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
const pkcs8Pem = privateKey.export({ type: 'pkcs8', format: 'pem' });

// OIDs chuẩn X.509
const OID_SHA256_WITH_RSA = oid([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]);
const OID_COMMON_NAME = oid([0x55, 0x04, 0x03]);
const OID_ORG_NAME = oid([0x55, 0x04, 0x0a]);
const OID_SAN = oid([0x55, 0x1d, 0x11]);
const OID_BASIC_CONSTRAINTS = oid([0x55, 0x1d, 0x13]);

const algId = seq(OID_SHA256_WITH_RSA, Buffer.from([0x05, 0x00]));
const name = seq(
  set(seq(OID_ORG_NAME, utf8('Container Monitor Dev TLS'))),
  set(seq(OID_COMMON_NAME, utf8('localhost')))
);

// Hiệu lực rộng để không bị lệch đồng hồ hệ thống trong môi trường thử nghiệm
const notBefore = new Date(Date.UTC(2024, 0, 1, 0, 0, 0));
const notAfter = new Date(Date.UTC(2035, 11, 31, 23, 59, 59));
const validity = seq(generalizedTime(notBefore), generalizedTime(notAfter));

// Subject Alternative Name: DNS:localhost, IP:127.0.0.1
const sanValue = seq(
  tlv(0x82, Buffer.from('localhost', 'ascii')),
  tlv(0x87, Buffer.from([127, 0, 0, 1]))
);
const extensions = tlv(
  0xa3,
  seq(
    seq(OID_BASIC_CONSTRAINTS, octets(seq())),
    seq(OID_SAN, octets(sanValue))
  )
);

const serial = crypto.randomBytes(16);
serial[0] &= 0x7f;

const tbsCert = seq(
  tlv(0xa0, derInt(2)), // X.509 v3
  derInt(serial),
  algId,
  name,
  validity,
  name,
  spkiDer,
  extensions
);

const signature = crypto.sign('sha256', tbsCert, privateKey);
const bitStringSig = tlv(0x03, Buffer.concat([Buffer.from([0x00]), signature]));
const certDer = seq(tbsCert, algId, bitStringSig);
const certPem =
  '-----BEGIN CERTIFICATE-----\n' +
  certDer.toString('base64').match(/.{1,64}/g).join('\n') +
  '\n-----END CERTIFICATE-----\n';

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'fullchain.pem'), certPem, 'utf8');
fs.writeFileSync(path.join(outDir, 'privkey.pem'), pkcs8Pem, 'utf8');

// Tự kiểm tra lại bằng trình đọc X509 gốc của OpenSSL bên trong Node.js
const parsed = new crypto.X509Certificate(certPem);
if (!parsed.checkPrivateKey(privateKey)) {
  throw new Error('Private key does not match generated X.509 certificate');
}
console.log(`[TLS] Generated fallback X.509v3 cert: ${parsed.subject} (${parsed.subjectAltName})`);
