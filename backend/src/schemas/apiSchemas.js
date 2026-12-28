// File: src/schemas/apiSchemas.js
// Tập trung định nghĩa Zod v4 schema cho các REST endpoint trọng yếu
const { z } = require('zod');

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const DEVICE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const emailField = z
  .string({ error: 'Email không hợp lệ!' })
  .trim()
  .toLowerCase()
  .max(254, 'Email quá dài (tối đa 254 ký tự)!')
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email không hợp lệ!');

const objectIdField = (label = 'ID') =>
  z
    .string({ error: `${label} không hợp lệ!` })
    .trim()
    .regex(OBJECT_ID_RE, `${label} không hợp lệ!`);

const deviceIdField = z
  .string({ error: 'Thiếu deviceId hợp lệ!' })
  .trim()
  .regex(DEVICE_ID_RE, 'Device ID chỉ gồm chữ, số, _, - (tối đa 64 ký tự)!');

// ===== AUTH =====
const requestOtpSchema = z
  .object({
    email: emailField,
  })
  .passthrough();

const registerSchema = z
  .object({
    name: z
      .string({ error: 'Tên hiển thị không hợp lệ!' })
      .trim()
      .min(1, 'Vui lòng nhập họ tên!')
      .max(100, 'Tên tối đa 100 ký tự!'),
    email: emailField,
    password: z
      .string({ error: 'Mật khẩu phải từ 8–72 ký tự!' })
      .min(8, 'Mật khẩu phải từ 8–72 ký tự!')
      .max(72, 'Mật khẩu phải từ 8–72 ký tự!'),
    otp: z
      .string({ error: 'Mã OTP không hợp lệ!' })
      .trim()
      .min(4, 'Mã OTP không hợp lệ!')
      .max(16, 'Mã OTP không hợp lệ!'),
    roleName: z.string().trim().optional(),
  })
  .passthrough();

const loginSchema = z
  .object({
    email: z
      .string({ error: 'Email hoặc mật khẩu không chính xác!' })
      .trim()
      .toLowerCase()
      .min(1, 'Email hoặc mật khẩu không chính xác!')
      .max(254, 'Email hoặc mật khẩu không chính xác!'),
    password: z
      .string({ error: 'Email hoặc mật khẩu không chính xác!' })
      .min(1, 'Email hoặc mật khẩu không chính xác!')
      .max(72, 'Email hoặc mật khẩu không chính xác!'),
  })
  .passthrough();

const forgotPasswordSchema = z
  .object({
    email: emailField,
  })
  .passthrough();

const resetPasswordSchema = z
  .object({
    email: emailField,
    otp: z
      .string({ error: 'Mã OTP không hợp lệ!' })
      .trim()
      .min(4, 'Mã OTP không hợp lệ!')
      .max(16, 'Mã OTP không hợp lệ!'),
    newPassword: z
      .string({ error: 'Mật khẩu mới phải từ 8–72 ký tự!' })
      .min(8, 'Mật khẩu mới phải từ 8–72 ký tự!')
      .max(72, 'Mật khẩu mới phải từ 8–72 ký tự!'),
  })
  .passthrough();

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: 'Vui lòng nhập mật khẩu hiện tại!' })
      .min(1, 'Vui lòng nhập mật khẩu hiện tại!')
      .max(72, 'Mật khẩu không hợp lệ!'),
    newPassword: z
      .string({ error: 'Mật khẩu mới phải từ 8–72 ký tự!' })
      .min(8, 'Mật khẩu mới phải từ 8–72 ký tự!')
      .max(72, 'Mật khẩu mới phải từ 8–72 ký tự!'),
  })
  .passthrough();

// ===== CONTAINERS =====
const CONTAINER_STATUSES = ['active', 'inactive', 'maintenance'];

const createContainerSchema = z
  .object({
    code: z
      .string({ error: 'Mã container (code) không hợp lệ (1–32 ký tự)!' })
      .trim()
      .min(1, 'Mã container (code) không hợp lệ (1–32 ký tự)!')
      .max(32, 'Mã container (code) không hợp lệ (1–32 ký tự)!'),
    deviceId: deviceIdField,
    name: z.string().trim().max(120, 'Tên xe tối đa 120 ký tự!').optional(),
    licensePlate: z.string().trim().max(32, 'Biển số tối đa 32 ký tự!').optional(),
    trackingNumber: z.string().trim().max(64, 'Mã theo dõi tối đa 64 ký tự!').optional(),
    status: z.enum(CONTAINER_STATUSES, { error: 'Trạng thái container không hợp lệ!' }).optional(),
  })
  .passthrough();

const updateContainerSchema = z
  .object({
    code: z.string().trim().min(1, 'Mã container không hợp lệ!').max(32, 'Mã container không hợp lệ!').optional(),
    deviceId: deviceIdField.optional(),
    name: z.string().trim().max(120, 'Tên container không hợp lệ!').optional(),
    licensePlate: z.string().trim().max(32, 'Biển số xe không hợp lệ!').optional(),
    trackingNumber: z.string().trim().max(64, 'Mã theo dõi không hợp lệ!').optional(),
    status: z.enum(CONTAINER_STATUSES, { error: 'Trạng thái container không hợp lệ!' }).optional(),
  })
  .passthrough();

const assignDriverSchema = z
  .object({
    driverId: objectIdField('ID tài xế'),
  })
  .passthrough();

// ===== ROAD HAZARDS =====
const createRoadHazardSchema = z
  .object({
    category: z.enum(['congestion', 'accident', 'flood', 'construction', 'weight_limit']).optional(),
    severity: z.enum(['warning', 'danger']).optional(),
    title: z.string().trim().max(120, 'Tiêu đề tối đa 120 ký tự!').optional(),
    note: z.string().trim().max(240, 'Ghi chú tối đa 240 ký tự!').optional(),
    latitude: z.coerce
      .number({ error: 'Tọa độ sự cố trên bản đồ không hợp lệ!' })
      .min(-90, 'Tọa độ sự cố trên bản đồ không hợp lệ!')
      .max(90, 'Tọa độ sự cố trên bản đồ không hợp lệ!'),
    longitude: z.coerce
      .number({ error: 'Tọa độ sự cố trên bản đồ không hợp lệ!' })
      .min(-180, 'Tọa độ sự cố trên bản đồ không hợp lệ!')
      .max(180, 'Tọa độ sự cố trên bản đồ không hợp lệ!'),
    radiusKm: z.coerce.number().min(0.2).max(5).optional(),
    durationHours: z.coerce.number().min(1).max(24).optional(),
  })
  .refine((d) => !(d.latitude === 0 && d.longitude === 0), {
    message: 'Tọa độ sự cố trên bản đồ không hợp lệ!',
    path: ['latitude'],
  })
  .passthrough();

// ===== TELEMETRY QUERIES =====
const TELEMETRY_FIELD_PRESETS = ['all', 'gps', 'env', 'gas', 'motion', 'security'];

const deviceLatestQuerySchema = z
  .object({
    deviceId: deviceIdField,
  })
  .passthrough();

const deviceHistoryQuerySchema = z
  .object({
    deviceId: deviceIdField,
    limit: z.coerce.number().int().min(1).max(500).optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
    fields: z.enum(TELEMETRY_FIELD_PRESETS).optional(),
  })
  .passthrough();

const objectIdParamSchema = z
  .object({
    id: objectIdField('ID'),
  })
  .passthrough();

module.exports = {
  TELEMETRY_FIELD_PRESETS,
  requestOtpSchema,
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  createContainerSchema,
  updateContainerSchema,
  assignDriverSchema,
  createRoadHazardSchema,
  deviceLatestQuerySchema,
  deviceHistoryQuerySchema,
  objectIdParamSchema,
};
