// File: src/controllers/authCtrl.js
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const Role = require('../models/role');
const Container = require('../models/container');
const OTP = require('../models/otp'); // fallback khi Redis không có
const { sendEmailOTP } = require('../services/email');
const { generateToken } = require('../utils/jwt');
const { invalidateUserState } = require('../middlewares/auth');
const { redisGet, redisSet, redisDel, isReady } = require('../config/redis');
const { isString, isEmail, normEmail } = require('../utils/validate');

const isProd = process.env.NODE_ENV === 'production';
const BCRYPT_COST = 12;
const OTP_TTL = 300;      // 5 phút
const MAX_OTP_TRIES = 5;

// ★ BẢO MẬT: Cho phép người dùng tự đăng ký làm Tài xế (Driver) hoặc Khách (Guest - Chỉ xem).
// Riêng vai trò Admin cao nhất khóa chặt, chỉ Admin hiện tại mới có quyền cấp.
const REGISTERABLE_ROLES = (process.env.REGISTERABLE_ROLES || 'Driver,Guest')
  .split(',').map(s => s.trim()).filter(Boolean);

const DEMO_GUEST_EMAIL = 'guest@container.local';

// Hash giả để login luôn tốn thời gian bcrypt dù email không tồn tại
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_COST);

const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

const fail = (res, code, message) => res.status(code).json({ message });
const serverError = (res, tag, err) => {
  console.error(`[authCtrl - ${tag}]`, err);
  return fail(res, 500, 'Lỗi server');
};

// ==========================================
// 1. YÊU CẦU OTP
// ==========================================
exports.requestOTP = async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? normEmail(req.body.email) : '';
    if (!isEmail(email)) return fail(res, 400, 'Email không hợp lệ!');
    if (email === DEMO_GUEST_EMAIL) {
      return fail(res, 403, 'Tài khoản Khách dùng thử không sử dụng mật khẩu riêng. Hãy bấm nút Vào nhanh chế độ Khách!');
    }

    if (await User.exists({ email })) {
      return fail(res, 400, 'Email này đã được sử dụng!');
    }

    const otpCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const otpKey = `otp:${email}`;

    // Lưu đồng thời vào cả Redis (nếu có) và MongoDB để đảm bảo không bao giờ mất OTP
    if (isReady()) {
      try {
        await redisSet(otpKey, otpCode, OTP_TTL);
        await redisDel(`otp_try:${email}`);
      } catch (err) {
        console.warn('[authCtrl] Redis lưu OTP thất bại:', err.message);
      }
    }
    try {
      await OTP.deleteMany({ email, purpose: 'register' });
      await OTP.create({ email, otp: otpCode, purpose: 'register' });
    } catch (err) {
      console.warn('[authCtrl] MongoDB lưu OTP lỗi:', err.message);
    }

    const isSent = await sendEmailOTP(email, otpCode, 'register');
    if (!isSent) {
      // Production: không bao giờ trả OTP ra ngoài
      if (isProd) return fail(res, 503, 'Không gửi được email OTP. Vui lòng thử lại sau.');
      console.warn('[authCtrl] ⚠️ Gửi email thất bại, trả OTP trực tiếp (DEV MODE)');
      return res.status(200).json({
        message: 'Email chưa cấu hình. OTP được trả trực tiếp (chỉ dùng khi dev).',
        otp: otpCode
      });
    }

    res.status(200).json({ message: 'Mã OTP đã được gửi đến email của bạn!' });
  } catch (error) {
    serverError(res, 'requestOTP', error);
  }
};

// ==========================================
// 2. XÁC NHẬN OTP & ĐĂNG KÝ
// ==========================================
exports.register = async (req, res) => {
  try {
    const { name, email: rawEmail, password, otp, roleName } = req.body || {};
    const email = typeof rawEmail === 'string' ? normEmail(rawEmail) : '';
    const cleanName = typeof name === 'string' ? name.trim() : '';

    if (
      !isString(cleanName, { max: 100 }) ||
      !isEmail(email) ||
      !isString(password, { min: 8, max: 72 }) ||
      !isString(otp, { max: 16 }) ||
      (roleName !== undefined && typeof roleName !== 'string')
    ) {
      return fail(res, 400, 'Thông tin đăng ký không hợp lệ (mật khẩu 8–72 ký tự)!');
    }

    const selectedRoleName = roleName || 'Driver';

    if (!REGISTERABLE_ROLES.includes(selectedRoleName)) {
      return fail(res, 403,
        `Không cho phép đăng ký với vai trò "${selectedRoleName}". Chỉ được chọn: ${REGISTERABLE_ROLES.join(', ')}`);
    }

    if (await User.exists({ email })) {
      return fail(res, 400, 'Email này đã được sử dụng!');
    }

    // ----- Xác thực OTP (giới hạn số lần thử) -----
    const inputOtp = otp.trim().toUpperCase();
    const otpKey = `otp:${email}`;
    const triesKey = `otp_try:${email}`;
    let otpValid = false;

    if (isReady()) {
      try {
        const tries = Number(await redisGet(triesKey)) || 0;
        if (tries >= MAX_OTP_TRIES) {
          await redisDel(otpKey);
          return fail(res, 429, 'Nhập sai OTP quá nhiều lần. Vui lòng yêu cầu mã mới!');
        }
        const stored = await redisGet(otpKey);
        if (stored !== null && stored !== undefined) {
          otpValid = safeEqual(stored, inputOtp);
          if (!otpValid) await redisSet(triesKey, tries + 1, OTP_TTL);
        } else {
          // Redis không có OTP (có thể lưu bị lỗi) → thử MongoDB
          otpValid = !!(await OTP.exists({ email, otp: inputOtp, purpose: 'register' }));
        }
      } catch (err) {
        console.warn('[authCtrl] Redis verify OTP lỗi, fallback MongoDB:', err.message);
        otpValid = !!(await OTP.exists({ email, otp: inputOtp, purpose: 'register' }));
      }
    } else {
      otpValid = !!(await OTP.exists({ email, otp: inputOtp, purpose: 'register' }));
    }

    if (!otpValid) {
      return fail(res, 400, 'Mã OTP không hợp lệ hoặc đã hết hạn (quá 5 phút)!');
    }

    const selectedRole = await Role.findOne({ name: selectedRoleName }).select('_id').lean();
    if (!selectedRole) {
      return fail(res, 500, 'Vai trò chưa được cấu hình trong hệ thống. Liên hệ quản trị viên!');
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_COST);

    let newUser;
    try {
      newUser = await User.create({
        name: cleanName,
        email,
        password: hashedPassword,
        role: selectedRole._id
      });
    } catch (err) {
      if (err.code === 11000) return fail(res, 400, 'Email này đã được sử dụng!');
      throw err;
    }

    // Xóa OTP đã dùng ở cả Redis và MongoDB
    if (isReady()) {
      await redisDel(otpKey);
      await redisDel(triesKey);
    }
    await OTP.deleteMany({ email, purpose: 'register' });

    res.status(201).json({
      message: 'Đăng ký tài khoản thành công!',
      user: { id: newUser._id, name: newUser.name, email: newUser.email, role: selectedRoleName }
    });
  } catch (error) {
    serverError(res, 'register', error);
  }
};

// ==========================================
// 3. ĐĂNG NHẬP
// ==========================================
exports.login = async (req, res) => {
  try {
    const { email: rawEmail, password } = req.body || {};
    const BAD = 'Email hoặc mật khẩu không chính xác!';
    const email = typeof rawEmail === 'string' ? normEmail(rawEmail) : '';

    if (!isEmail(email) || !isString(password, { max: 72 })) return fail(res, 400, BAD);

    const user = await User.findOne({ email }).select('+password').populate('role');

    // Luôn chạy bcrypt để thời gian phản hồi không lộ email có tồn tại hay không
    const isMatch = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
    if (!user || !isMatch) return fail(res, 400, BAD);

    if (!user.isActive) {
      return fail(res, 403, 'Tài khoản đã bị vô hiệu hóa. Liên hệ quản trị viên!');
    }
    if (!user.role) {
      return fail(res, 403, 'Tài khoản chưa được cấp chức vụ. Liên hệ quản trị viên!');
    }

    const token = generateToken(user._id, user.role._id);

    res.status(200).json({
      message: 'Đăng nhập thành công!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role.name,
        isDemoGuest: user.email === DEMO_GUEST_EMAIL,
      }
    });
  } catch (error) {
    serverError(res, 'login', error);
  }
};

// ==========================================
// 3.5. VÀO XEM NHANH VỚI TƯ CÁCH KHÁCH (1-Click Demo Guest)
// ==========================================
exports.guestLogin = async (_req, res) => {
  try {
    let guestRole = await Role.findOne({ name: 'Guest' }).select('_id name').lean();
    if (!guestRole) {
      const createdRole = await Role.create({
        name: 'Guest',
        description: 'Khách tham quan - Xem trực tuyến bản đồ, cảm biến & nhắn tin hỗ trợ (Chỉ đọc)',
      });
      guestRole = { _id: createdRole._id, name: 'Guest' };
    }

    let guestUser = await User.findOne({ email: DEMO_GUEST_EMAIL }).lean();
    if (!guestUser) {
      const randomPw = crypto.randomBytes(24).toString('base64url');
      const doc = await User.create({
        name: 'Khách tham quan',
        email: DEMO_GUEST_EMAIL,
        password: await bcrypt.hash(randomPw, BCRYPT_COST),
        role: guestRole._id,
        isActive: true,
      });
      guestUser = doc.toObject();
    }

    if (!guestUser.isActive) {
      return fail(res, 403, 'Chế độ Khách trải nghiệm nhanh hiện đang tạm khóa bởi Quản trị viên!');
    }

    const token = generateToken(guestUser._id, guestRole._id);
    res.status(200).json({
      message: 'Đã vào chế độ Khách tham quan (Chỉ xem)!',
      token,
      user: {
        id: guestUser._id,
        name: guestUser.name,
        email: guestUser.email,
        role: 'Guest',
        isDemoGuest: true,
      },
    });
  } catch (error) {
    serverError(res, 'guestLogin', error);
  }
};

// ==========================================
// 4. THÔNG TIN USER HIỆN TẠI
// ==========================================
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('role', 'name description');

    if (!user) {
      return res.status(404).json({ status: 'error', message: 'Không tìm thấy người dùng!' });
    }
    if (!user.isActive) {
      return res.status(403).json({ status: 'error', message: 'Tài khoản đã bị vô hiệu hóa!' });
    }

    const roleName = user.role ? user.role.name : 'Chưa phân quyền';
    let assignedContainer = null;
    if (roleName === 'Driver') {
      assignedContainer = await Container.findOne({ assignedDriver: user._id })
        .select('_id code name deviceId licensePlate status')
        .lean();
    }

    res.json({
      status: 'success',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: roleName,
        isActive: user.isActive,
        isDemoGuest: user.email === DEMO_GUEST_EMAIL,
        driverProfile: roleName === 'Driver' ? user.driverProfile || {} : undefined,
        assignedContainer,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('[authCtrl - getMe]', error);
    res.status(500).json({ status: 'error', message: 'Lỗi server' });
  }
};

// ==========================================
// 5. QUÊN MẬT KHẨU — GỬI OTP ĐẶT LẠI MẬT KHẨU
// ==========================================
exports.requestResetOTP = async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? normEmail(req.body.email) : '';
    if (!isEmail(email)) return fail(res, 400, 'Email không hợp lệ!');
    if (email === DEMO_GUEST_EMAIL) {
      return fail(res, 403, 'Tài khoản Khách dùng thử không sử dụng mật khẩu riêng. Hãy bấm nút Vào nhanh chế độ Khách!');
    }

    const user = await User.findOne({ email }).select('_id isActive').lean();
    if (!user) {
      if (isProd) {
        return res.status(200).json({ message: 'Nếu email tồn tại trong hệ thống, mã OTP đã được gửi!' });
      }
      return fail(res, 404, 'Không tìm thấy tài khoản với email này!');
    }
    if (!user.isActive) {
      return fail(res, 403, 'Tài khoản đã bị vô hiệu hóa. Liên hệ quản trị viên!');
    }

    const otpCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const otpKey = `fp_otp:${email}`;

    if (isReady()) {
      try {
        await redisSet(otpKey, otpCode, OTP_TTL);
        await redisDel(`fp_try:${email}`);
      } catch (err) {
        console.warn('[authCtrl] Redis lưu reset OTP lỗi:', err.message);
      }
    }
    try {
      await OTP.deleteMany({ email, purpose: 'reset' });
      await OTP.create({ email, otp: otpCode, purpose: 'reset' });
    } catch (err) {
      console.warn('[authCtrl] MongoDB lưu reset OTP lỗi:', err.message);
    }

    const isSent = await sendEmailOTP(email, otpCode, 'reset');
    if (!isSent) {
      if (isProd) return fail(res, 503, 'Không gửi được email OTP. Vui lòng thử lại sau.');
      console.warn('[authCtrl] ⚠️ Gửi email reset thất bại, trả OTP trực tiếp (DEV MODE)');
      return res.status(200).json({
        message: 'Email chưa cấu hình. OTP đặt lại mật khẩu trả trực tiếp (chỉ dùng khi dev).',
        otp: otpCode,
      });
    }

    res.status(200).json({ message: 'Mã OTP đặt lại mật khẩu đã được gửi tới email của bạn!' });
  } catch (error) {
    serverError(res, 'requestResetOTP', error);
  }
};

// ==========================================
// 6. XÁC NHẬN OTP & ĐẶT LẠI MẬT KHẨU
// ==========================================
exports.resetPassword = async (req, res) => {
  try {
    const { email: rawEmail, otp, newPassword } = req.body || {};
    const email = typeof rawEmail === 'string' ? normEmail(rawEmail) : '';
    const inputOtp = typeof otp === 'string' ? otp.trim().toUpperCase() : '';

    if (!isEmail(email) || !isString(inputOtp, { max: 16 }) || !isString(newPassword, { min: 8, max: 72 })) {
      return fail(res, 400, 'Thông tin không hợp lệ (mật khẩu mới từ 8–72 ký tự)!');
    }
    if (email === DEMO_GUEST_EMAIL) {
      return fail(res, 403, 'Tài khoản Khách dùng thử không cho phép đặt lại mật khẩu!');
    }

    const user = await User.findOne({ email }).select('_id isActive').lean();
    if (!user) return fail(res, 400, 'Mã OTP không hợp lệ hoặc đã hết hạn!');
    if (!user.isActive) return fail(res, 403, 'Tài khoản đã bị vô hiệu hóa!');

    const otpKey = `fp_otp:${email}`;
    const triesKey = `fp_try:${email}`;
    let otpValid = false;

    if (isReady()) {
      try {
        const tries = Number(await redisGet(triesKey)) || 0;
        if (tries >= MAX_OTP_TRIES) {
          await redisDel(otpKey);
          return fail(res, 429, 'Nhập sai OTP quá nhiều lần. Vui lòng yêu cầu mã mới!');
        }
        const stored = await redisGet(otpKey);
        if (stored !== null && stored !== undefined) {
          otpValid = safeEqual(stored, inputOtp);
          if (!otpValid) await redisSet(triesKey, tries + 1, OTP_TTL);
        } else {
          otpValid = !!(await OTP.exists({ email, otp: inputOtp, purpose: 'reset' }));
        }
      } catch (err) {
        console.warn('[authCtrl] Redis verify reset OTP lỗi, fallback MongoDB:', err.message);
        otpValid = !!(await OTP.exists({ email, otp: inputOtp, purpose: 'reset' }));
      }
    } else {
      otpValid = !!(await OTP.exists({ email, otp: inputOtp, purpose: 'reset' }));
    }

    if (!otpValid) {
      return fail(res, 400, 'Mã OTP không hợp lệ hoặc đã hết hạn (quá 5 phút)!');
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_COST);
    await User.findByIdAndUpdate(user._id, { $set: { password: hashedPassword } });
    await invalidateUserState(user._id);

    if (isReady()) {
      await Promise.allSettled([redisDel(otpKey), redisDel(triesKey)]);
    }
    await OTP.deleteMany({ email, purpose: 'reset' });

    res.json({ status: 'success', message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' });
  } catch (error) {
    serverError(res, 'resetPassword', error);
  }
};

// ==========================================
// 7. ĐỔI MẬT KHẨU KHI ĐÃ ĐĂNG NHẬP
// ==========================================
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!isString(currentPassword, { max: 72 }) || !isString(newPassword, { min: 8, max: 72 })) {
      return fail(res, 400, 'Mật khẩu mới phải từ 8 đến 72 ký tự!');
    }
    if (currentPassword === newPassword) {
      return fail(res, 400, 'Mật khẩu mới phải khác mật khẩu hiện tại!');
    }

    const user = await User.findById(req.user.id).select('+password email isActive');
    if (!user) return fail(res, 404, 'Người dùng không tồn tại!');
    if (!user.isActive) return fail(res, 403, 'Tài khoản đã bị vô hiệu hóa!');
    if (user.email === DEMO_GUEST_EMAIL) {
      return fail(res, 403, 'Tài khoản Khách dùng thử công cộng không cho phép đổi mật khẩu. Hãy đăng ký tài khoản riêng nếu cần!');
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) return fail(res, 400, 'Mật khẩu hiện tại không chính xác!');

    user.password = await bcrypt.hash(newPassword, BCRYPT_COST);
    await user.save();
    await invalidateUserState(user._id);

    res.json({ status: 'success', message: 'Đã cập nhật mật khẩu thành công!' });
  } catch (error) {
    serverError(res, 'changePassword', error);
  }
};