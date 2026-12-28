// File: tests/backend.test.js
// Bộ kiểm thử tự động Backend (Node 20+ built-in node:test) — chạy độc lập không cần DB/Redis thật
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

process.env.JWT_SECRET = 'unit_test_jwt_secret_at_least_32_characters_long_2026';
process.env.DEVICE_API_KEY = 'unit_test_esp32_api_key_secret';
process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'silent';

const { Writable } = require('node:stream');
const validate = require('../src/utils/validate');
const { generateToken, verifyJwt } = require('../src/utils/jwt');
const { verifyApiKey } = require('../src/middlewares/apiKey');
const User = require('../src/models/user');
const Role = require('../src/models/role');
const DeviceData = require('../src/models/deviceData');
const Container = require('../src/models/container');
const Alert = require('../src/models/alert');
const RoadHazard = require('../src/models/roadHazard');
const authMiddleware = require('../src/middlewares/auth');
const deviceDataCtrl = require('../src/controllers/deviceDataCtrl');
const roadHazardCtrl = require('../src/controllers/roadHazardCtrl');
const uploadCtrl = require('../src/controllers/uploadCtrl');
const { sendEmailOTP, buildOtpEmailContent } = require('../src/services/email');
const OTP = require('../src/models/otp');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
    },
  };
}

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

describe('1. Kiểm tra cú pháp toàn bộ mã nguồn Backend (src/)', () => {
  it('Tất cả file .js trong src/ đều hợp lệ cú pháp Node.js', () => {
    const srcDir = path.resolve(__dirname, '../src');
    const files = collectJsFiles(srcDir);
    assert.ok(files.length >= 30, `Kỳ vọng >= 30 module, thực tế: ${files.length}`);
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf8');
      assert.doesNotThrow(() => new vm.Script(code, { filename: file }));
    }
  });
});

describe('2. Tiện ích kiểm tra dữ liệu & chống XSS URL (validate.js)', () => {
  it('Nhận diện đúng MongoDB ObjectId và Email chuẩn hóa', () => {
    assert.equal(validate.isObjectId('507f1f77bcf86cd799439011'), true);
    assert.equal(validate.isObjectId('invalid-id'), false);
    assert.equal(validate.normEmail('  Admin@Example.COM '), 'admin@example.com');
    assert.equal(validate.isEmail(validate.normEmail('  Admin@Example.COM ')), true);
    assert.equal(validate.toInt('999', 10, 1, 100), 100);
  });

  it('Chỉ cho phép https:// hoặc /api/uploads/ và chặn javascript:/data:', () => {
    assert.equal(validate.isSafeUrl('https://cdn.example.com/report.pdf'), true);
    assert.equal(validate.isSafeUrl('/api/uploads/550e8400-e29b-41d4-a716-446655440000.png'), true);
    assert.equal(validate.isSafeUrl('javascript:alert(1)'), false);
    assert.equal(validate.isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(validate.isSafeUrl('http://insecure.example.com/a.png'), false);
  });
});

describe('3. Xác thực JWT HS256 (jwt.js)', () => {
  it('Ký, giải mã đúng payload và từ chối token bị giả mạo chữ ký', () => {
    const uid = '507f1f77bcf86cd799439011';
    const rid = '507f1f77bcf86cd799439022';
    const token = generateToken(uid, rid);
    const decoded = verifyJwt(token);
    assert.equal(decoded.id, uid);
    assert.equal(decoded.role, rid);

    const tampered = token.slice(0, -4) + 'XXXX';
    assert.throws(() => verifyJwt(tampered));
  });

  it('Từ chối ký JWT nếu JWT_SECRET ngắn hơn 32 ký tự', () => {
    const saved = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'too_short_secret';
    try {
      assert.throws(() => generateToken('1', '2'), /tối thiểu 32 ký tự/);
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });
});

describe('4. Xác thực phần cứng ESP32 X-API-Key (apiKey.js)', () => {
  it('Chặn 401 khi thiếu header, 403 khi sai key và cho qua khi khớp constant-time', () => {
    const res1 = createMockRes();
    let called = false;
    verifyApiKey({ headers: {} }, res1, () => { called = true; });
    assert.equal(res1.statusCode, 401);
    assert.equal(called, false);

    const res2 = createMockRes();
    verifyApiKey({ headers: { 'x-api-key': 'wrong_key' } }, res2, () => { called = true; });
    assert.equal(res2.statusCode, 403);
    assert.equal(called, false);

    const res3 = createMockRes();
    verifyApiKey({ headers: { 'x-api-key': process.env.DEVICE_API_KEY } }, res3, () => { called = true; });
    assert.equal(called, true);
  });

  it('Fail-closed trả 500 trên production nếu quên cấu hình DEVICE_API_KEY', () => {
    const savedKey = process.env.DEVICE_API_KEY;
    const savedEnv = process.env.NODE_ENV;
    delete process.env.DEVICE_API_KEY;
    process.env.NODE_ENV = 'production';
    try {
      const res = createMockRes();
      verifyApiKey({ headers: { 'x-api-key': 'any' } }, res, () => {});
      assert.equal(res.statusCode, 500);
    } finally {
      process.env.DEVICE_API_KEY = savedKey;
      process.env.NODE_ENV = savedEnv;
    }
  });
});

describe('5. Middleware Auth & Phân quyền RBAC (auth.js)', () => {
  const origUserFind = User.findById;
  const origRoleFind = Role.findById;

  after(() => {
    User.findById = origUserFind;
    Role.findById = origRoleFind;
  });

  it('Chặn 403 ACCOUNT_DISABLED ngay lập tức khi tài khoản bị khóa', async () => {
    const uid = '507f1f77bcf86cd799439099';
    const rid = '507f1f77bcf86cd799439088';
    User.findById = () => ({
      select: () => ({
        lean: async () => ({ _id: uid, isActive: false, role: rid }),
      }),
    });

    const token = generateToken(uid, rid);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let passed = false;

    await authMiddleware.verifyToken(req, res, () => { passed = true; });
    assert.equal(res.statusCode, 403);
    assert.equal(res.body?.code, 'ACCOUNT_DISABLED');
    assert.equal(passed, false);
  });

  it('checkRole chặn Driver truy cập API quản trị và cho phép Admin', async () => {
    const driverRoleId = '507f1f77bcf86cd799439071';
    const adminRoleId = '507f1f77bcf86cd799439072';

    Role.findById = (id) => ({
      select: () => ({
        lean: async () => ({ name: id === adminRoleId ? 'Admin' : 'Driver' }),
      }),
    });

    const guard = authMiddleware.checkRole(['Admin']);

    const resDriver = createMockRes();
    let driverAllowed = false;
    await guard({ user: { id: 'u1', role: driverRoleId } }, resDriver, () => { driverAllowed = true; });
    assert.equal(resDriver.statusCode, 403);
    assert.equal(driverAllowed, false);

    const reqAdmin = { user: { id: 'u2', role: adminRoleId } };
    const resAdmin = createMockRes();
    let adminAllowed = false;
    await guard(reqAdmin, resAdmin, () => { adminAllowed = true; });
    assert.equal(adminAllowed, true);
    assert.equal(reqAdmin.user.roleName, 'Admin');
  });
});

describe('6. Chuẩn hóa dữ liệu cảm biến ESP32 & giữ nguyên null khi DHT11 lỗi (deviceDataCtrl.js)', () => {
  const origCreate = DeviceData.create;
  const origContainerFind = Container.find;
  const origContainerFindOne = Container.findOne;
  const origAlertInsertMany = Alert.insertMany;
  let createdDocs = [];

  before(() => {
    Container.find = () => ({
      select: () => ({
        lean: async () => [{ deviceId: 'ESP32_UNIT_01' }],
      }),
    });
    Container.findOne = () => ({
      select: () => ({
        lean: async () => ({ _id: '507f1f77bcf86cd799439055', code: 'CONT-01' }),
      }),
    });
    Alert.insertMany = async () => [];
    DeviceData.create = async (payload) => {
      const doc = {
        ...payload,
        timestamp: new Date(),
        toObject() {
          return { ...this };
        },
      };
      createdDocs.push(doc);
      return doc;
    };
  });

  after(() => {
    DeviceData.create = origCreate;
    Container.find = origContainerFind;
    Container.findOne = origContainerFindOne;
    Alert.insertMany = origAlertInsertMany;
  });

  it('Bảo toàn temperatureIndoor = null (không ép thành 0°C) và ánh xạ đúng chuỗi cảnh báo từ Firmware', async () => {
    createdDocs = [];
    const req = {
      body: {
        deviceId: 'ESP32_UNIT_01',
        temperatureIndoor: null,
        humidity: null,
        lpgGas: '450.5',
        mq2_alert: 'NGUY HIEM!',
        mq7_danger: 'SO TAN NGAY!',
        fireRisk: 'PHAT HIEN LUA',
        motionStatus: 'VA DAP!',
        flameDetected: true,
      },
      app: { get: () => null },
    };
    const res = createMockRes();

    await deviceDataCtrl.postDeviceData(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(createdDocs.length, 1);

    const saved = createdDocs[0];
    assert.equal(saved.temperatureIndoor, null);
    assert.equal(saved.humidity, null);
    assert.equal(saved.lpgGas, 450.5);
    assert.equal(saved.mq2_alert, 'NGUY_HIEM');
    assert.equal(saved.mq7_danger, 'NGUY_HIEM');
    assert.equal(saved.fireRisk, 'CAO');
    assert.equal(saved.motionStatus, 'VA_DAP');
    assert.equal(saved.flameDetected, true);
  });
});

describe('7. Kiểm tra Magic Bytes tải tệp đính kèm Chat (uploadCtrl.js)', () => {
  const uploadedFiles = [];

  after(() => {
    const uploadDir = path.resolve(__dirname, '../uploads');
    for (const f of uploadedFiles) {
      try {
        fs.unlinkSync(path.join(uploadDir, f));
      } catch {
        // ignore
      }
    }
  });

  it('Từ chối mã độc HTML/Script giả danh file .txt và từ chối path traversal', async () => {
    const spoofReq = {
      body: Buffer.from('<script>alert("xss")</script>', 'utf8'),
      get: (h) => (h === 'x-file-name' ? 'notes.txt' : undefined),
    };
    const spoofRes = createMockRes();
    await uploadCtrl.uploadFile(spoofReq, spoofRes);
    assert.equal(spoofRes.statusCode, 400);

    const travRes = createMockRes();
    uploadCtrl.serveFile({ params: { filename: '../.env' } }, travRes);
    assert.equal(travRes.statusCode, 400);
  });

  it('Chấp nhận file PNG hợp lệ có chữ ký Magic Bytes chuẩn', async () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const okReq = {
      body: pngHeader,
      get: (h) => (h === 'x-file-name' ? 'sensor-photo.png' : undefined),
    };
    const okRes = createMockRes();
    await uploadCtrl.uploadFile(okReq, okRes);
    assert.equal(okRes.statusCode, 201);
    assert.equal(okRes.body?.data?.mimeType, 'image/png');
    assert.match(okRes.body?.data?.url || '', /^\/api\/uploads\/[a-f0-9-]{36}\.png$/i);

    const stored = path.basename(okRes.body.data.url);
    uploadedFiles.push(stored);
  });
});

describe('8. Tương thích dịch vụ gửi OTP Email với Nodemailer v10 (email.js)', () => {
  it('Trả về false an toàn không văng lỗi khi thiếu cấu hình EMAIL_USER/EMAIL_PASS', async () => {
    const savedUser = process.env.EMAIL_USER;
    const savedPass = process.env.EMAIL_PASS;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
    try {
      const ok = await sendEmailOTP('driver@example.com', '12345678', 'register');
      assert.equal(ok, false);
    } finally {
      if (savedUser !== undefined) process.env.EMAIL_USER = savedUser;
      if (savedPass !== undefined) process.env.EMAIL_PASS = savedPass;
    }
  });
  it('Tạo mẫu Email OTP đẹp, phân biệt mục đích register/reset, có bản text và chống XSS', () => {
    const fixedExpiry = new Date('2026-12-18T10:30:00.000Z');
    const regMail = buildOtpEmailContent({
      emailTo: 'driver+<tag>@container.local',
      otpCode: '48291735',
      purpose: 'register',
      expiresAt: fixedExpiry,
    });
    assert.match(regMail.subject, /đăng ký/i);
    assert.ok(regMail.text.includes('48291735'));
    assert.ok(regMail.html.includes('48291735'));
    assert.ok(regMail.html.includes('XÁC THỰC TÀI KHOẢN MỚI'));
    assert.ok(!regMail.html.includes('<tag>'));
    assert.ok(regMail.html.includes('&lt;tag&gt;'));

    const resetMail = buildOtpEmailContent({
      emailTo: 'driver@container.local',
      otpCode: '90817263',
      purpose: 'reset',
      expiresAt: fixedExpiry,
    });
    assert.match(resetMail.subject, /đặt lại mật khẩu/i);
    assert.ok(resetMail.html.includes('KHÔI PHỤC MẬT KHẨU'));
    assert.ok(resetMail.html.includes('90817263'));
  });
});

describe('9. Kiểm tra toàn bộ Mongoose Schemas không bị trùng lặp Index (models/)', () => {
  it('Nạp tất cả models và biên dịch index mà không phát sinh cảnh báo Duplicate schema index', () => {
    const warnings = [];
    const onWarning = (w) => {
      if (String(w?.message || w).includes('Duplicate schema index')) {
        warnings.push(String(w?.message || w));
      }
    };
    process.on('warning', onWarning);
    try {
      const modelsDir = path.resolve(__dirname, '../src/models');
      for (const f of fs.readdirSync(modelsDir)) {
        if (f.endsWith('.js')) {
          const model = require(path.join(modelsDir, f));
          if (model?.schema) {
            model.schema.indexes();
          }
        }
      }
      assert.deepEqual(warnings, []);
    } finally {
      process.off('warning', onWarning);
    }
  });
});

describe('10. Kiểm tra sao lưu MongoDB Gzip & Chữ ký AWS S3 SigV4 (backupMongoToS3.js)', () => {
  const mongoose = require('mongoose');
  const zlib = require('zlib');
  const { buildAwsSigV4Headers, serializeBackupRecord } = require('../src/scripts/backupMongoToS3');

  it('Tạo đúng chữ ký chuẩn AWS4-HMAC-SHA256 kèm mã hóa phía máy chủ AES256 cho Amazon S3', () => {
    const payload = zlib.gzipSync(Buffer.from('{"meta":{"database":"container_monitoring"}}\n', 'utf8'));
    const fixedDate = new Date('2026-12-06T02:00:00.000Z');

    const signed = buildAwsSigV4Headers({
      method: 'PUT',
      bucket: 'container-monitor-backups',
      region: 'ap-southeast-1',
      key: 'mongodb-backups/2026/12/container_monitoring-2026-12-06.ndjson.gz',
      bodyBuffer: payload,
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      now: fixedDate,
    });

    assert.equal(
      signed.url,
      'https://container-monitor-backups.s3.ap-southeast-1.amazonaws.com/mongodb-backups/2026/12/container_monitoring-2026-12-06.ndjson.gz'
    );
    assert.equal(signed.headers['x-amz-server-side-encryption'], 'AES256');
    assert.equal(signed.headers['x-amz-date'], '20261206T020000Z');
    assert.match(
      signed.headers.Authorization,
      /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20261206\/ap-southeast-1\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-server-side-encryption, Signature=[0-9a-f]{64}$/
    );

    assert.throws(() => buildAwsSigV4Headers({ bucket: '', key: 'a', bodyBuffer: payload }), /AWS S3/);
  });

  it('Bảo toàn toàn vẹn kiểu dữ liệu BSON ObjectId ($oid) và Date ($date) khi xuất NDJSON', () => {
    const oid = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');
    const ts = new Date('2026-12-06T03:30:00.000Z');
    const line = serializeBackupRecord('devicedatas', { _id: oid, deviceId: 'EEE01', timestamp: ts, lpgGas: 120 });
    const parsed = JSON.parse(line);

    assert.equal(parsed.collection, 'devicedatas');
    assert.deepEqual(parsed.doc._id, { $oid: '507f1f77bcf86cd799439011' });
    assert.deepEqual(parsed.doc.timestamp, { $date: '2026-12-06T03:30:00.000Z' });
    assert.equal(parsed.doc.lpgGas, 120);
  });
});

describe('11. Kiểm tra tạo hội thoại Chat 1-1 bằng pairKey & chống null participant (chatCtrl.js)', () => {
  const Conversation = require('../src/models/conversation');
  const User = require('../src/models/user');
  const chatCtrl = require('../src/controllers/chatCtrl');

  it('Upsert hội thoại 1-1 bằng khóa vô hướng pairKey (không dùng $all trong upsert gây lỗi MongoDB code 54)', async () => {
    const uA = '507f1f77bcf86cd799439022';
    const uB = '507f1f77bcf86cd799439011';
    const convId = '507f1f77bcf86cd799439099';

    const origUserFindOne = User.findOne;
    const origConvFindOne = Conversation.findOne;
    const origConvUpsert = Conversation.findOneAndUpdate;
    const origConvFindById = Conversation.findById;

    let capturedFilter = null;
    let capturedOpts = null;

    User.findOne = () => ({ select: () => ({ lean: async () => ({ _id: uB }) }) });
    Conversation.findOne = () => ({ select: () => ({ lean: async () => null }) });
    Conversation.findOneAndUpdate = async (filter, _update, opts) => {
      capturedFilter = filter;
      capturedOpts = opts;
      return { _id: convId };
    };
    Conversation.findById = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => ({
            _id: convId,
            pairKey: `${uB}:${uA}`,
            participants: [
              { _id: uB, name: 'Tài xế B', role: { name: 'Driver' } },
              null,
              { _id: uA, name: 'Admin A', role: { name: 'Admin' } },
            ],
            unreadCount: { [uA]: 0, [uB]: 0 },
          }),
        }),
      }),
    });

    try {
      const req = { user: { id: uA }, body: { targetUserId: uB } };
      const res = createMockRes();
      await chatCtrl.getOrCreateConversation(req, res);

      assert.equal(res.statusCode, 200);
      assert.deepEqual(capturedFilter, { pairKey: `${uB}:${uA}` });
      assert.equal(capturedOpts.returnDocument, 'after');
      assert.equal(res.body.data.participants.length, 2);
      assert.equal(res.body.data.participants[0].roleName, 'Driver');
    } finally {
      User.findOne = origUserFindOne;
      Conversation.findOne = origConvFindOne;
      Conversation.findOneAndUpdate = origConvUpsert;
      Conversation.findById = origConvFindById;
    }
  });

  it('Từ chối chat với chính mình hoặc targetUserId sai định dạng ObjectId', async () => {
    const selfRes = createMockRes();
    await chatCtrl.getOrCreateConversation(
      { user: { id: '507f1f77bcf86cd799439011' }, body: { targetUserId: '507f1f77bcf86cd799439011' } },
      selfRes
    );
    assert.equal(selfRes.statusCode, 400);

    const badRes = createMockRes();
    await chatCtrl.getOrCreateConversation(
      { user: { id: '507f1f77bcf86cd799439011' }, body: { targetUserId: 'not-an-id' } },
      badRes
    );
    assert.equal(badRes.statusCode, 400);
  });
});

describe('12. Kiểm tra mô hình 3 vai trò mới (Admin / Driver / Guest) & 1-click Khách (authCtrl.js)', () => {
  const { ROLES, DEMO_GUEST_EMAIL } = require('../src/scripts/seedRoles');
  const Role = require('../src/models/role');
  const User = require('../src/models/user');
  const authCtrl = require('../src/controllers/authCtrl');

  it('Danh mục Role chuẩn hóa đúng 3 vai trò Admin, Driver, Guest (không còn Manager)', () => {
    const names = ROLES.map((r) => r.name);
    assert.deepEqual(names, ['Admin', 'Driver', 'Guest']);
    assert.equal(DEMO_GUEST_EMAIL, 'guest@container.local');
  });

  it('guestLogin cấp JWT hợp lệ cho Khách tham quan và chặn đổi mật khẩu tài khoản Khách dùng chung', async () => {
    const origRoleFind = Role.findOne;
    const origUserFind = User.findOne;
    const origUserFindById = User.findById;
    const savedSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'unit_test_secret_key_with_at_least_32_characters_long';

    const roleId = '507f1f77bcf86cd799439055';
    const guestId = '507f1f77bcf86cd799439066';

    Role.findOne = () => ({ select: () => ({ lean: async () => ({ _id: roleId, name: 'Guest' }) }) });
    User.findOne = () => ({
      lean: async () => ({ _id: guestId, name: 'Khách tham quan', email: DEMO_GUEST_EMAIL, isActive: true }),
    });
    User.findById = () => ({
      select: async () => ({ _id: guestId, email: DEMO_GUEST_EMAIL, isActive: true, password: 'x' }),
    });

    try {
      const loginRes = createMockRes();
      await authCtrl.guestLogin({}, loginRes);
      assert.equal(loginRes.statusCode, 200);
      assert.equal(loginRes.body.user.role, 'Guest');
      assert.equal(loginRes.body.user.isDemoGuest, true);
      assert.ok(typeof loginRes.body.token === 'string' && loginRes.body.token.length > 20);

      const pwRes = createMockRes();
      await authCtrl.changePassword(
        { user: { id: guestId }, body: { currentPassword: 'OldPassword123', newPassword: 'NewPassword456' } },
        pwRes
      );
      assert.equal(pwRes.statusCode, 403);
    } finally {
      Role.findOne = origRoleFind;
      User.findOne = origUserFind;
      User.findById = origUserFindById;
      if (savedSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = savedSecret;
    }
  });

  it('register cho phép tự đăng ký cả Tài xế (Driver) lẫn Khách (Guest) nhưng chặn Admin (403)', async () => {
    const origUserExists = User.exists;
    User.exists = async () => ({ _id: '507f1f77bcf86cd799439088' });
    try {
      const adminTry = createMockRes();
      await authCtrl.register(
        { body: { name: 'Hacker', email: 'h@test.com', password: 'Password123', otp: '12345678', roleName: 'Admin' } },
        adminTry
      );
      assert.equal(adminTry.statusCode, 403);

      // Driver và Guest không bị chặn 403 ở bước kiểm tra REGISTERABLE_ROLES (đi tiếp tới kiểm tra trùng email -> 400)
      for (const allowedRole of ['Driver', 'Guest']) {
        const res = createMockRes();
        await authCtrl.register(
          { body: { name: 'User', email: 'u@test.com', password: 'Password123', otp: '12345678', roleName: allowedRole } },
          res
        );
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /Email này đã được sử dụng/);
      }
    } finally {
      User.exists = origUserExists;
    }
  });

  it('requestOTP sinh mã OTP 8 chữ số và register chấp nhận OTP dán có khoảng trắng', async () => {
    const origExists = User.exists;
    const origOtpDel = OTP.deleteMany;
    const origOtpCreate = OTP.create;
    const origOtpFindOne = OTP.findOne;
    const origRoleFindOne = Role.findOne;
    const origUserCreate = User.create;
    const savedUserEnv = process.env.EMAIL_USER;
    const savedPassEnv = process.env.EMAIL_PASS;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;

    let savedOtpDoc = null;
    User.exists = async () => null;
    OTP.deleteMany = async () => ({ deletedCount: 1 });
    OTP.create = async (doc) => {
      savedOtpDoc = { ...doc, tries: 0 };
      return savedOtpDoc;
    };
    OTP.findOne = () => ({ select: () => ({ lean: async () => savedOtpDoc }) });
    Role.findOne = () => ({ select: () => ({ lean: async () => ({ _id: '507f1f77bcf86cd799439056', name: 'Driver' }) }) });
    User.create = async (doc) => ({ _id: '507f1f77bcf86cd799439099', ...doc });

    try {
      const otpRes = createMockRes();
      await authCtrl.requestOTP({ body: { email: 'newdriver@test.com' } }, otpRes);
      assert.equal(otpRes.statusCode, 200);
      assert.match(otpRes.body.otp || '', /^\d{8}$/);
      assert.equal(savedOtpDoc.otp, otpRes.body.otp);

      const spacedOtp = `${otpRes.body.otp.slice(0, 4)} ${otpRes.body.otp.slice(4)}`;
      const regRes = createMockRes();
      await authCtrl.register(
        {
          body: {
            name: 'Tài xế Mới',
            email: 'newdriver@test.com',
            password: 'StrongPassword1',
            otp: spacedOtp,
            roleName: 'Driver',
          },
        },
        regRes
      );
      assert.equal(regRes.statusCode, 201);
      assert.equal(regRes.body.user.role, 'Driver');
    } finally {
      User.exists = origExists;
      OTP.deleteMany = origOtpDel;
      OTP.create = origOtpCreate;
      OTP.findOne = origOtpFindOne;
      Role.findOne = origRoleFindOne;
      User.create = origUserCreate;
      if (savedUserEnv !== undefined) process.env.EMAIL_USER = savedUserEnv;
      if (savedPassEnv !== undefined) process.env.EMAIL_PASS = savedPassEnv;
    }
  });
});

describe('13. Structured Logging (pino) & Correlation X-Request-Id (logger.js)', () => {
  const { createLogger, httpLoggerMiddleware } = require('../src/utils/logger');

  it('Xuất log JSON đúng cấu trúc và tự động che giấu thông tin nhạy cảm (redact)', () => {
    const chunks = [];
    const dest = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(chunk.toString('utf8'));
        cb();
      },
    });
    const testLog = createLogger(dest, { level: 'info' });
    testLog.info(
      {
        password: 'SuperSecretPassword123',
        token: 'jwt-secret-token-value',
        otp: 'AABBCCDD',
        req: { headers: { authorization: 'Bearer secret123', 'x-api-key': 'esp32-key' } },
        deviceId: 'EEE01',
      },
      'security_redaction_check'
    );

    const parsed = JSON.parse(chunks.join('').trim());
    assert.equal(parsed.msg, 'security_redaction_check');
    assert.equal(parsed.service, 'container-monitoring-backend');
    assert.equal(parsed.deviceId, 'EEE01');
    assert.equal(parsed.password, '[REDACTED]');
    assert.equal(parsed.token, '[REDACTED]');
    assert.equal(parsed.otp, '[REDACTED]');
    assert.equal(parsed.req.headers.authorization, '[REDACTED]');
    assert.equal(parsed.req.headers['x-api-key'], '[REDACTED]');
  });

  it('httpLoggerMiddleware gán X-Request-Id hợp lệ và gọi onFinish hook kèm duration', () => {
    let recordedDuration = null;
    const mw = httpLoggerMiddleware({
      onFinish: (_req, _res, durationSec) => {
        recordedDuration = durationSec;
      },
    });

    const listeners = {};
    const res = createMockRes();
    res.on = (ev, cb) => { listeners[ev] = cb; };

    const req = {
      method: 'GET',
      originalUrl: '/api/containers',
      headers: { 'x-request-id': 'req-trace-99' },
      ip: '127.0.0.1',
    };
    let nextCalled = false;
    mw(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(req.id, 'req-trace-99');
    assert.equal(res.headers['X-Request-Id'], 'req-trace-99');

    listeners.finish();
    assert.ok(typeof recordedDuration === 'number' && recordedDuration >= 0);
  });
});

describe('14. Prometheus /metrics & Bảo vệ truy cập Metrics (metrics.js + metricsAuth.js)', () => {
  const {
    normalizeRoutePath,
    recordHttpRequest,
    recordTelemetryIngest,
    recordAlertTriggered,
    setStatusProviders,
    renderMetrics,
    getContentType,
  } = require('../src/services/metrics');
  const { verifyMetricsAccess } = require('../src/middlewares/metricsAuth');

  it('Chuẩn hóa đường dẫn chứa ObjectId/UUID để tránh bùng nổ cardinality và xuất định dạng Prometheus', async () => {
    assert.equal(
      normalizeRoutePath({ originalUrl: '/api/containers/507f1f77bcf86cd799439011?foo=bar' }),
      '/api/containers/:id'
    );
    assert.equal(
      normalizeRoutePath({ originalUrl: '/api/uploads/550e8400-e29b-41d4-a716-446655440000.png' }),
      '/api/uploads/:filename'
    );

    setStatusProviders({
      getMongoUp: () => true,
      getRedisUp: () => true,
      getOnlineUsersCount: async () => 3,
    });
    recordHttpRequest({ method: 'GET', originalUrl: '/api/containers/507f1f77bcf86cd799439011' }, { statusCode: 200 }, 0.042);
    recordTelemetryIngest('EEE01', 'direct');
    recordAlertTriggered('gas_lpg', 'critical');

    const text = await renderMetrics();
    assert.match(getContentType(), /text\/plain/);
    assert.match(text, /container_monitor_http_requests_total\{.*route="\/api\/containers\/:id"/);
    assert.match(text, /container_monitor_iot_telemetry_ingested_total\{device_id="EEE01",mode="direct"\}/);
    assert.match(text, /container_monitor_iot_alerts_triggered_total\{type="gas_lpg",severity="critical"\}/);
    assert.match(text, /container_monitor_dependency_up\{dependency="mongodb"\} 1/);
    assert.match(text, /container_monitor_socket_online_users 3/);
  });

  it('Chặn truy cập công cộng qua NGINX không token (401), chặn Driver (403), cho phép nội bộ/METRICS_TOKEN/Admin', async () => {
    const savedMetricsToken = process.env.METRICS_TOKEN;
    const savedJwtSecret = process.env.JWT_SECRET;
    const origUserFindById = User.findById;
    const origRoleFindById = Role.findById;
    process.env.METRICS_TOKEN = 'prom_scrape_secret_token_2026_secure';
    process.env.JWT_SECRET = 'unit_test_jwt_secret_at_least_32_characters_long_2026';

    const adminRoleId = '507f1f77bcf86cd799439072';
    const driverRoleId = '507f1f77bcf86cd799439071';
    User.findById = (id) => ({
      select: () => ({
        lean: async () => ({
          _id: id,
          isActive: true,
          role: id === 'admin1' ? adminRoleId : driverRoleId,
        }),
      }),
    });
    Role.findById = (id) => ({
      select: () => ({
        lean: async () => ({ name: id === adminRoleId ? 'Admin' : 'Driver' }),
      }),
    });

    try {
      // 1. Request từ Internet đi qua NGINX (có X-Forwarded-For) không có token -> 401
      const extRes = createMockRes();
      let extNext = false;
      await verifyMetricsAccess(
        { headers: { 'x-forwarded-for': '203.0.113.5' }, socket: { remoteAddress: '172.18.0.2' } },
        extRes,
        () => { extNext = true; }
      );
      assert.equal(extRes.statusCode, 401);
      assert.equal(extNext, false);

      // 2. Request từ Internet với token Driver -> 403
      const driverToken = generateToken('driver1', driverRoleId);
      const drvRes = createMockRes();
      let drvNext = false;
      await verifyMetricsAccess(
        { headers: { 'x-forwarded-for': '203.0.113.5', authorization: `Bearer ${driverToken}` }, socket: {} },
        drvRes,
        () => { drvNext = true; }
      );
      assert.equal(drvRes.statusCode, 403);
      assert.equal(drvNext, false);

      // 3. Request trực tiếp nội bộ Docker/localhost (không qua proxy) -> Allow
      const intRes = createMockRes();
      let intNext = false;
      await verifyMetricsAccess(
        { headers: {}, socket: { remoteAddress: '127.0.0.1' } },
        intRes,
        () => { intNext = true; }
      );
      assert.equal(intNext, true);

      // 4. Request qua Internet có METRICS_TOKEN chuẩn -> Allow
      const tokRes = createMockRes();
      let tokNext = false;
      await verifyMetricsAccess(
        { headers: { 'x-forwarded-for': '203.0.113.5', authorization: `Bearer ${process.env.METRICS_TOKEN}` }, socket: {} },
        tokRes,
        () => { tokNext = true; }
      );
      assert.equal(tokNext, true);

      // 5. Request qua Internet có JWT Admin -> Allow
      const adminToken = generateToken('admin1', adminRoleId);
      const admRes = createMockRes();
      let admNext = false;
      await verifyMetricsAccess(
        { headers: { 'x-forwarded-for': '203.0.113.5', authorization: `Bearer ${adminToken}` }, socket: {} },
        admRes,
        () => { admNext = true; }
      );
      assert.equal(admNext, true);
    } finally {
      User.findById = origUserFindById;
      Role.findById = origRoleFindById;
      if (savedMetricsToken === undefined) delete process.env.METRICS_TOKEN;
      else process.env.METRICS_TOKEN = savedMetricsToken;
      process.env.JWT_SECRET = savedJwtSecret;
    }
  });
});

describe('15. Socket.IO Presence đa tiến trình & Fallback In-Memory (socketHandlers.js)', () => {
  const {
    onlineUsers,
    markSocketOnline,
    markSocketOffline,
    getOnlineUserIds,
    isUserOnline,
    cleanupInstancePresence,
  } = require('../src/services/socketHandlers');

  it('Quản lý đúng trạng thái multi-tab (2 socket cùng 1 user) ở chế độ fallback in-memory', async () => {
    await cleanupInstancePresence();
    const first = await markSocketOnline('user_multi_1', 'sock_a');
    const second = await markSocketOnline('user_multi_1', 'sock_b');
    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(await isUserOnline('user_multi_1'), true);

    const onlineAfterOneLeft = await markSocketOffline('user_multi_1', 'sock_a');
    assert.equal(onlineAfterOneLeft, false);
    assert.equal(await isUserOnline('user_multi_1'), true);

    const allLeft = await markSocketOffline('user_multi_1', 'sock_b');
    assert.equal(allLeft, true);
    assert.equal(await isUserOnline('user_multi_1'), false);
    assert.equal((await getOnlineUserIds()).has('user_multi_1'), false);
    onlineUsers.clear();
  });

  it('chat:typing nhận payload null không gây TypeError làm sập server', async () => {
    const Conversation = require('../src/models/conversation');
    const origConvFind = Conversation.find;
    Conversation.find = () => ({ select: () => ({ lean: async () => [] }) });

    const handlers = {};
    const fakeSocket = {
      id: 'sock_typing_test',
      userId: 'u_typing_test',
      roleName: 'Guest',
      rooms: new Set(['user:u_typing_test']),
      join: (r) => fakeSocket.rooms.add(r),
      leave: (r) => fakeSocket.rooms.delete(r),
      on: (ev, fn) => { handlers[ev] = fn; },
      broadcast: { to: () => ({ emit: () => {} }) },
    };
    const fakeIo = {
      engine: { clientsCount: 1 },
      to: () => ({ emit: () => {} }),
    };

    try {
      const { setupSocket } = require('../src/services/socketHandlers');
      let connCb = null;
      setupSocket({
        use: () => {},
        on: (ev, fn) => { if (ev === 'connection') connCb = fn; },
        engine: fakeIo.engine,
        to: fakeIo.to,
      });
      assert.equal(typeof connCb, 'function');
      await connCb(fakeSocket);

      assert.doesNotThrow(() => handlers['chat:typing'](null));
      assert.doesNotThrow(() => handlers['chat:typing']('bad-payload'));
      assert.doesNotThrow(() => handlers['chat:typing']({ conversationId: 'invalid-id', isTyping: true }));
    } finally {
      Conversation.find = origConvFind;
      await cleanupInstancePresence();
      onlineUsers.clear();
    }
  });
});

describe('16. Bảo mật Gói A — tokenVersion, phân quyền tệp /uploads & chat:unreadUpdate', () => {
  const User = require('../src/models/user');
  const Conversation = require('../src/models/conversation');
  const Message = require('../src/models/message');
  const authMiddleware = require('../src/middlewares/auth');
  const uploadCtrl = require('../src/controllers/uploadCtrl');
  const chatCtrl = require('../src/controllers/chatCtrl');
  const { generateToken } = require('../src/utils/jwt');

  it('verifyToken từ chối JWT cũ khi user.tokenVersion đã tăng (đổi/reset mật khẩu)', async () => {
    const savedSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'unit_test_secret_key_with_at_least_32_characters_long';
    const origFindById = User.findById;

    const uid = '507f1f77bcf86cd799439091';
    const rid = '507f1f77bcf86cd799439092';
    User.findById = () => ({
      select: () => ({
        lean: async () => ({ _id: uid, isActive: true, role: rid, tokenVersion: 2 }),
      }),
    });

    try {
      const oldToken = generateToken(uid, rid, 1);
      const resOld = createMockRes();
      let passedOld = false;
      await authMiddleware.verifyToken({ headers: { authorization: `Bearer ${oldToken}` } }, resOld, () => { passedOld = true; });
      assert.equal(resOld.statusCode, 401);
      assert.equal(resOld.body?.code, 'TOKEN_INVALID');
      assert.equal(passedOld, false);

      const newToken = generateToken(uid, rid, 2);
      const resNew = createMockRes();
      let passedNew = false;
      await authMiddleware.verifyToken({ headers: { authorization: `Bearer ${newToken}` } }, resNew, () => { passedNew = true; });
      assert.equal(passedNew, true);
    } finally {
      User.findById = origFindById;
      if (savedSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = savedSecret;
    }
  });

  it('uploadCtrl.serveFile chặn người dùng không thuộc hội thoại tải tệp đính kèm (403)', async () => {
    const origMsgFindOne = Message.findOne;
    const origConvExists = Conversation.exists;

    Message.findOne = () => ({
      select: () => ({
        lean: async () => ({ conversation: '507f1f77bcf86cd7994390aa' }),
      }),
    });
    Conversation.exists = async () => null;

    try {
      const res = createMockRes();
      await uploadCtrl.serveFile(
        { params: { filename: '550e8400-e29b-41d4-a716-446655440000.png' }, user: { id: 'intruder1' } },
        res
      );
      assert.equal(res.statusCode, 403);
    } finally {
      Message.findOne = origMsgFindOne;
      Conversation.exists = origConvExists;
    }
  });

  it('chatCtrl.markAsRead phát chat:unreadUpdate về chính người đọc và chat:seen cho đối phương', async () => {
    const origConvFindOne = Conversation.findOne;
    const origConvUpdateOne = Conversation.updateOne;
    const origMsgUpdateMany = Message.updateMany;

    const emitted = [];
    const fakeIo = {
      to: (room) => ({
        emit: (event, payload) => emitted.push({ room, event, payload }),
      }),
    };

    Conversation.findOne = () => ({
      select: () => ({
        lean: async () => ({ _id: '507f1f77bcf86cd7994390bb', participants: ['reader1', 'sender2'] }),
      }),
    });
    Message.updateMany = async () => ({ modifiedCount: 1 });
    Conversation.updateOne = async () => ({ modifiedCount: 1 });

    try {
      const res = createMockRes();
      await chatCtrl.markAsRead(
        {
          user: { id: 'reader1' },
          params: { conversationId: '507f1f77bcf86cd7994390bb' },
          app: { get: (k) => (k === 'io' ? fakeIo : null) },
        },
        res
      );
      assert.equal(res.statusCode, 200);
      assert.ok(emitted.some((e) => e.room === 'user:reader1' && e.event === 'chat:unreadUpdate' && e.payload.unreadCount === 0));
      assert.ok(emitted.some((e) => e.room === 'user:sender2' && e.event === 'chat:seen' && e.payload.seenBy === 'reader1'));
    } finally {
      Conversation.findOne = origConvFindOne;
      Conversation.updateOne = origConvUpdateOne;
      Message.updateMany = origMsgUpdateMany;
    }
  });
});

describe('17. Tách dữ liệu mạch thật EEE01 và dữ liệu mẫu RAM không ghi DB (deviceDataCtrl + sampleTelemetry)', () => {
  it('EEE01 gửi telemetry mặc định không còn nhân bản sang xe khác (0 multiplex)', async () => {
    const origMultiplex = process.env.MULTIPLEX_DEVICE_ID;
    const origCreate = DeviceData.create;
    const origInsertMany = DeviceData.insertMany;
    const origContainerFind = Container.find;
    const origContainerFindOne = Container.findOne;
    const origAlertInsertMany = Alert.insertMany;

    delete process.env.MULTIPLEX_DEVICE_ID;
    const created = [];
    let insertManyCalled = 0;
    const emitted = [];

    DeviceData.create = async (payload) => {
      const doc = { ...payload, toObject() { return { ...this }; } };
      created.push(doc);
      return doc;
    };
    DeviceData.insertMany = async () => {
      insertManyCalled += 1;
      return [];
    };
    Container.find = () => ({ select: () => ({ lean: async () => [{ deviceId: 'EEE01' }, { deviceId: 'EEE02' }] }) });
    Container.findOne = () => ({ select: () => ({ lean: async () => ({ _id: '507f1f77bcf86cd799439055', code: 'EEE01' }) }) });
    Alert.insertMany = async () => [];

    const fakeIo = {
      to: (r1) => ({
        to: (r2) => ({
          emit: (ev, payload) => emitted.push({ rooms: [r1, r2], ev, deviceId: payload.deviceId, source: payload.source }),
        }),
      }),
    };

    try {
      const res = createMockRes();
      await deviceDataCtrl.postDeviceData(
        { body: { deviceId: 'EEE01', temperatureIndoor: 29.5, lpgGas: 120 }, app: { get: (k) => (k === 'io' ? fakeIo : null) } },
        res
      );
      assert.equal(res.statusCode, 201);
      assert.equal(insertManyCalled, 0);
      assert.equal(created.length, 1);
      assert.equal(created[0].deviceId, 'EEE01');
      assert.equal(created[0].source, 'direct');
      assert.equal(emitted.length, 1);
      assert.equal(emitted[0].deviceId, 'EEE01');
      assert.deepEqual(emitted[0].rooms, ['devices:all', 'device:EEE01']);
    } finally {
      if (origMultiplex === undefined) delete process.env.MULTIPLEX_DEVICE_ID;
      else process.env.MULTIPLEX_DEVICE_ID = origMultiplex;
      DeviceData.create = origCreate;
      DeviceData.insertMany = origInsertMany;
      Container.find = origContainerFind;
      Container.findOne = origContainerFindOne;
      Alert.insertMany = origAlertInsertMany;
    }
  });

  it('Xe chưa có phần cứng (EEE02–EEE06) nhận dữ liệu mẫu khác biệt trên RAM với 0 byte ghi MongoDB, còn EEE01 giữ nguyên thật', async () => {
    const origFindOne = DeviceData.findOne;
    const origFind = DeviceData.find;
    const origAgg = DeviceData.aggregate;
    const origCreate = DeviceData.create;
    const origExists = Container.exists;
    const origCFind = Container.find;

    let writesCount = 0;
    DeviceData.create = async () => { writesCount += 1; };
    DeviceData.findOne = () => ({ sort: () => ({ lean: async () => null }) });
    DeviceData.find = () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) });
    DeviceData.aggregate = async () => [];
    Container.exists = async ({ deviceId }) => ['EEE01', 'EEE02', 'EEE03'].includes(deviceId);
    Container.find = () => ({
      select: () => ({
        lean: async () => [{ deviceId: 'EEE01' }, { deviceId: 'EEE02' }, { deviceId: 'EEE03' }, { deviceId: 'EEE06' }],
      }),
    });

    try {
      const adminUser = { id: 'admin1', roleName: 'Admin' };

      // EEE01 là xe thật: chưa gửi gói tin -> trả null thật chứ không giả lập
      const r1 = createMockRes();
      await deviceDataCtrl.getLatestData({ query: { deviceId: 'EEE01' }, user: adminUser }, r1);
      assert.equal(r1.statusCode, 200);
      assert.equal(r1.body.data, null);

      // EEE02 và EEE03: trả dữ liệu mẫu RAM khác nhau, không ghi MongoDB
      const r2 = createMockRes();
      await deviceDataCtrl.getLatestData({ query: { deviceId: 'EEE02' }, user: adminUser }, r2);
      const r3 = createMockRes();
      await deviceDataCtrl.getLatestData({ query: { deviceId: 'EEE03' }, user: adminUser }, r3);

      assert.equal(r2.body.data.isSimulated, true);
      assert.equal(r2.body.data.source, 'sample');
      assert.equal(r3.body.data.isSimulated, true);
      assert.notEqual(r2.body.data.latitude, r3.body.data.latitude);
      assert.notEqual(r2.body.data.lpgGas, r3.body.data.lpgGas);

      // Lịch sử cho EEE02 trả 24 điểm trên RAM và hỗ trợ lọc from/to
      const rh = createMockRes();
      await deviceDataCtrl.getHistoryData({ query: { deviceId: 'EEE02', limit: '60' }, user: adminUser }, rh);
      assert.equal(rh.statusCode, 200);
      assert.equal(rh.body.count, 24);
      assert.equal(rh.body.data[0].isSimulated, true);

      const futureRes = createMockRes();
      await deviceDataCtrl.getHistoryData(
        { query: { deviceId: 'EEE02', limit: '60', from: new Date(Date.now() + 600000).toISOString() }, user: adminUser },
        futureRes
      );
      assert.equal(futureRes.statusCode, 200);
      assert.equal(futureRes.body.count, 0);

      // getAllDevicesLatest trả 3 xe mẫu (EEE02, EEE03, EEE06), bỏ qua EEE01 rỗng
      const rall = createMockRes();
      await deviceDataCtrl.getAllDevicesLatest({ user: adminUser }, rall);
      assert.equal(rall.statusCode, 200);
      assert.equal(rall.body.count, 3);
      assert.deepEqual(rall.body.data.map((d) => d.deviceId), ['EEE02', 'EEE03', 'EEE06']);
      assert.equal(rall.body.data.find((d) => d.deviceId === 'EEE06').speed, 0);
      assert.equal(writesCount, 0);
    } finally {
      DeviceData.findOne = origFindOne;
      DeviceData.find = origFind;
      DeviceData.aggregate = origAgg;
      DeviceData.create = origCreate;
      Container.exists = origExists;
      Container.find = origCFind;
    }
  });
});

describe('18. Điểm cảnh báo sự cố giao thông trên tuyến (roadHazardCtrl)', () => {
  it('Tạo cảnh báo kẹt xe hợp lệ, từ chối tọa độ (0,0) và kiểm soát giới hạn của Driver', async () => {
    const origCount = RoadHazard.countDocuments;
    const origCreate = RoadHazard.create;
    const origUserFindById = User.findById;

    const emitted = [];
    const fakeIo = { emit: (ev, payload) => emitted.push({ ev, payload }) };
    User.findById = () => ({ select: () => ({ lean: async () => ({ name: 'Tài xế A' }) }) });
    RoadHazard.countDocuments = async () => 0;
    RoadHazard.create = async (doc) => ({ _id: '507f1f77bcf86cd7994390dd', ...doc, toObject() { return { ...this }; } });

    try {
      const badRes = createMockRes();
      await roadHazardCtrl.createRoadHazard(
        { user: { id: 'driver1', roleName: 'Driver' }, body: { latitude: 0, longitude: 0 }, app: { get: () => fakeIo } },
        badRes
      );
      assert.equal(badRes.statusCode, 400);

      const okRes = createMockRes();
      await roadHazardCtrl.createRoadHazard(
        {
          user: { id: 'driver1', roleName: 'Driver' },
          body: { category: 'congestion', severity: 'danger', title: 'Kẹt xe Ngã tư Thủ Đức', latitude: 10.848, longitude: 106.772, durationHours: 3 },
          app: { get: (k) => (k === 'io' ? fakeIo : null) },
        },
        okRes
      );
      assert.equal(okRes.statusCode, 201);
      assert.equal(okRes.body.data.category, 'congestion');
      assert.equal(okRes.body.data.severity, 'danger');
      assert.equal(emitted.length, 1);
      assert.equal(emitted[0].ev, 'roadHazard:updated');

      RoadHazard.countDocuments = async () => 5;
      const limitRes = createMockRes();
      await roadHazardCtrl.createRoadHazard(
        {
          user: { id: 'driver1', roleName: 'Driver' },
          body: { category: 'congestion', latitude: 10.85, longitude: 106.77 },
          app: { get: () => fakeIo },
        },
        limitRes
      );
      assert.equal(limitRes.statusCode, 429);
    } finally {
      RoadHazard.countDocuments = origCount;
      RoadHazard.create = origCreate;
      User.findById = origUserFindById;
    }
  });

  it('resolveRoadHazard chặn tài xế khác gỡ điểm nhưng cho phép chủ báo cáo hoặc Admin', async () => {
    const origFindById = RoadHazard.findById;
    const origUpdate = RoadHazard.findByIdAndUpdate;
    const emitted = [];
    const fakeIo = { emit: (ev, payload) => emitted.push({ ev, payload }) };

    RoadHazard.findById = () => ({ select: () => ({ lean: async () => ({ _id: '507f1f77bcf86cd7994390dd', reportedBy: 'driver1', status: 'active' }) }) });
    RoadHazard.findByIdAndUpdate = () => ({ lean: async () => ({ _id: '507f1f77bcf86cd7994390dd', status: 'resolved' }) });

    try {
      const otherDriverRes = createMockRes();
      await roadHazardCtrl.resolveRoadHazard(
        { params: { id: '507f1f77bcf86cd7994390dd' }, user: { id: 'driver2', roleName: 'Driver' }, app: { get: () => fakeIo } },
        otherDriverRes
      );
      assert.equal(otherDriverRes.statusCode, 403);

      const ownerRes = createMockRes();
      await roadHazardCtrl.resolveRoadHazard(
        { params: { id: '507f1f77bcf86cd7994390dd' }, user: { id: 'driver1', roleName: 'Driver' }, app: { get: (k) => (k === 'io' ? fakeIo : null) } },
        ownerRes
      );
      assert.equal(ownerRes.statusCode, 200);
      assert.equal(ownerRes.body.data.status, 'resolved');
      assert.equal(emitted.length, 1);
    } finally {
      RoadHazard.findById = origFindById;
      RoadHazard.findByIdAndUpdate = origUpdate;
    }
  });
});

describe('19. Kiểm định đầu vào chuẩn Zod v4 (validateSchema & apiSchemas)', () => {
  const { validateBody, validateQuery } = require('../src/middlewares/validateSchema');
  const {
    registerSchema,
    createRoadHazardSchema,
    deviceHistoryQuerySchema,
  } = require('../src/schemas/apiSchemas');

  it('validateBody từ chối payload sai định dạng với 400 VALIDATION_ERROR và chuẩn hóa dữ liệu hợp lệ', () => {
    const mw = validateBody(registerSchema);

    let nextCalled = false;
    const badRes = createMockRes();
    mw({ body: { name: 'A', email: 'not-an-email', password: '123', otp: '12345678' } }, badRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(badRes.statusCode, 400);
    assert.equal(badRes.body.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(badRes.body.errors) && badRes.body.errors.length >= 1);

    const req = { body: { name: '  Nguyễn An  ', email: '  AN@EXAMPLE.COM ', password: 'Password@123', otp: '12345678' } };
    const okRes = createMockRes();
    mw(req, okRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.body.name, 'Nguyễn An');
    assert.equal(req.body.email, 'an@example.com');
  });

  it('createRoadHazardSchema chặn tọa độ (0, 0) và tự ép kiểu số tọa độ hợp lệ', () => {
    const mw = validateBody(createRoadHazardSchema);
    const badRes = createMockRes();
    let passed = false;
    mw({ body: { latitude: 0, longitude: 0 } }, badRes, () => { passed = true; });
    assert.equal(passed, false);
    assert.equal(badRes.statusCode, 400);

    const req = { body: { category: 'accident', latitude: '10.848', longitude: '106.772', durationHours: '4' } };
    mw(req, createMockRes(), () => { passed = true; });
    assert.equal(passed, true);
    assert.equal(req.body.latitude, 10.848);
    assert.equal(req.body.longitude, 106.772);
    assert.equal(req.body.durationHours, 4);
  });

  it('deviceHistoryQuerySchema kiểm soát fields preset và giới hạn limit', () => {
    const mw = validateQuery(deviceHistoryQuerySchema);
    const badRes = createMockRes();
    let passed = false;
    mw({ query: { deviceId: 'EEE01', fields: 'invalid_preset' } }, badRes, () => { passed = true; });
    assert.equal(passed, false);
    assert.equal(badRes.statusCode, 400);

    const req = { query: { deviceId: 'EEE01', fields: 'gps', limit: '500' } };
    mw(req, createMockRes(), () => { passed = true; });
    assert.equal(passed, true);
    assert.equal(req.validatedQuery.fields, 'gps');
    assert.equal(req.validatedQuery.limit, 500);
  });
});

describe('20. Đặc tả OpenAPI 3.1, Scalar Docs & Telemetry fields projection', () => {
  const { buildOpenApiSpec } = require('../src/docs/openapi');

  it('buildOpenApiSpec sinh đặc tả OpenAPI 3.1.0 đầy đủ securitySchemes và các nhánh API cốt lõi', () => {
    const spec = buildOpenApiSpec('/');
    assert.equal(spec.openapi, '3.1.0');
    assert.ok(spec.components.securitySchemes.BearerAuth);
    assert.ok(spec.components.securitySchemes.DeviceApiKey);
    assert.ok(spec.paths['/api/health']);
    assert.ok(spec.paths['/api/auth/login']);
    assert.ok(spec.paths['/api/device-data']);
    assert.ok(spec.paths['/api/device-data/history']);
    assert.ok(spec.paths['/api/road-hazards']);
  });

  it('getHistoryData với fields=gps chỉ trả các trường GPS tinh gọn và bỏ bớt trường khí/nhiệt độ', async () => {
    const origFind = DeviceData.find;
    const origExists = Container.exists;

    let selectedProjection = null;
    DeviceData.find = () => ({
      sort: () => ({
        limit: () => ({
          select: (proj) => {
            selectedProjection = proj;
            return { lean: async () => [] };
          },
          lean: async () => [],
        }),
      }),
    });
    Container.exists = async () => ({ _id: 'c2' });

    try {
      const res = createMockRes();
      await deviceDataCtrl.getHistoryData(
        {
          user: { id: 'admin1', roleName: 'Admin' },
          query: { deviceId: 'EEE02', fields: 'gps', limit: '5' },
        },
        res
      );
      assert.equal(res.statusCode, 200);
      assert.ok(selectedProjection && selectedProjection.includes('latitude') && !selectedProjection.includes('lpgGas'));
      assert.equal(res.body.data.length, 5);
      const first = res.body.data[0];
      assert.ok('latitude' in first && 'longitude' in first && 'speed' in first && 'timestamp' in first);
      assert.equal('lpgGas' in first, false);
      assert.equal('temperatureIndoor' in first, false);
    } finally {
      DeviceData.find = origFind;
      Container.exists = origExists;
    }
  });
});
