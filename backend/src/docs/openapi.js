// File: src/docs/openapi.js
// Đặc tả OpenAPI 3.1.0 cho toàn bộ REST API của Container Monitoring System
const pkg = require('../../package.json');

function buildOpenApiSpec(serverUrl = '/') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Container Monitoring System API',
      version: pkg.version || '1.0.0',
      description:
        'Tài liệu OpenAPI 3.1 tương tác cho Hệ thống Giám sát An toàn Xe Container Chở Hàng Nguy Hiểm (Node.js 24, Express 5, MongoDB Atlas, Redis, Socket.IO).',
    },
    servers: [{ url: serverUrl, description: 'Active API Server' }],
    tags: [
      { name: 'System', description: 'Kiểm tra sức khỏe và Prometheus Metrics' },
      { name: 'Auth', description: 'Xác thực JWT, OTP Email 8 chữ số & Tài khoản Khách' },
      { name: 'Telemetry', description: 'Tiếp nhận cảm biến ESP32 (X-API-Key) & truy vấn lịch sử' },
      { name: 'Containers', description: 'Quản lý đội xe container và phân công tài xế' },
      { name: 'Alerts', description: 'Cảnh báo vượt ngưỡng thời gian thực và xác nhận xử lý' },
      { name: 'RoadHazards', description: 'Báo cáo sự cố giao thông trực tuyến trên tuyến A → B' },
      { name: 'Schedules', description: 'Điều phối lịch trình chuyến vận chuyển hàng nguy hiểm' },
      { name: 'Maintenance', description: 'Lịch bảo trì phương tiện và hiệu chuẩn cảm biến IoT' },
      { name: 'Chat', description: 'Nhắn tin 1-1 thời gian thực kèm tệp đính kèm' },
      { name: 'Users & Reports', description: 'Quản trị người dùng, hồ sơ tài xế và xuất báo cáo CSV' },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Nhập JWT Access Token nhận được từ POST /api/auth/login hoặc /api/auth/guest',
        },
        DeviceApiKey: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Khóa thiết bị phần cứng ESP32 dùng cho POST /api/device-data',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'error' },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string', example: 'Dữ liệu đầu vào không hợp lệ!' },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string' },
                  message: { type: 'string' },
                },
              },
            },
          },
        },
        TelemetryPayload: {
          type: 'object',
          required: ['deviceId'],
          properties: {
            deviceId: { type: 'string', example: 'EEE01' },
            temperatureIndoor: { type: ['number', 'null'], example: 27.4 },
            humidity: { type: ['number', 'null'], example: 58.2 },
            dewPoint: { type: ['number', 'null'], example: 18.5 },
            lpgGas: { type: 'number', example: 12 },
            mq2_ppm: { type: 'number', example: 85.4 },
            mq2_alert: { type: 'string', enum: ['BINH_THUONG', 'CANH_BAO', 'NGUY_HIEM'] },
            coGas: { type: 'number', example: 8 },
            mq7_ppm: { type: 'number', example: 12.1 },
            mq7_danger: { type: 'string', enum: ['AN_TOAN', 'CANH_BAO', 'NGUY_HIEM'] },
            flameIntensity: { type: 'number', example: 0 },
            flameDetected: { type: 'boolean', example: false },
            fireRisk: { type: 'string', enum: ['THAP', 'TRUNG_BINH', 'CAO'] },
            lightIntensity: { type: 'number', example: 4 },
            lightLeakDetected: { type: 'boolean', example: false },
            roll: { type: 'number', example: 1.2 },
            pitch: { type: 'number', example: -0.6 },
            tiltAngle: { type: 'number', example: 1.34 },
            shockDetected: { type: 'boolean', example: false },
            vibration: { type: 'boolean', example: false },
            motionStatus: { type: 'string', example: 'ON_DINH' },
            latitude: { type: 'number', example: 10.776889 },
            longitude: { type: 'number', example: 106.700806 },
            speed: { type: 'number', example: 42.5 },
            isValid: { type: 'boolean', example: true },
          },
        },
        RoadHazardInput: {
          type: 'object',
          required: ['latitude', 'longitude'],
          properties: {
            category: { type: 'string', enum: ['congestion', 'accident', 'flood', 'construction', 'weight_limit'], default: 'congestion' },
            severity: { type: 'string', enum: ['warning', 'danger'], default: 'warning' },
            title: { type: 'string', maxLength: 120, example: 'Kẹt xe Ngã tư Thủ Đức' },
            note: { type: 'string', maxLength: 240, example: 'Ùn tắc kéo dài hướng về cầu Sài Gòn' },
            latitude: { type: 'number', minimum: -90, maximum: 90, example: 10.8482 },
            longitude: { type: 'number', minimum: -180, maximum: 180, example: 106.7721 },
            radiusKm: { type: 'number', minimum: 0.2, maximum: 5, example: 0.8 },
            durationHours: { type: 'number', minimum: 1, maximum: 24, example: 3 },
          },
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['System'],
          summary: 'Kiểm tra trạng thái máy chủ, MongoDB Atlas và Redis',
          responses: {
            200: { description: 'Hệ thống hoạt động bình thường' },
            503: { description: 'MongoDB mất kết nối (degraded)' },
          },
        },
      },
      '/api/metrics': {
        get: {
          tags: ['System'],
          summary: 'Xuất chỉ số vận hành chuẩn Prometheus (Admin hoặc Metrics Token)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Văn bản Prometheus OpenMetrics' }, 401: { description: 'Chưa xác thực' } },
        },
      },
      '/api/auth/otp': {
        post: {
          tags: ['Auth'],
          summary: 'Gửi mã OTP 8 chữ số qua Email để đăng ký tài khoản',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' } } } } },
          },
          responses: { 200: { description: 'Đã gửi mã OTP qua email' }, 400: { description: 'Email không hợp lệ hoặc đã tồn tại' } },
        },
      },
      '/api/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Xác nhận OTP 8 chữ số và tạo tài khoản Driver / Guest',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'email', 'password', 'otp'],
                  properties: {
                    name: { type: 'string', example: 'Nguyễn Văn A' },
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8, maxLength: 72 },
                    otp: { type: 'string', example: '12345678' },
                    roleName: { type: 'string', enum: ['Driver', 'Guest'], default: 'Driver' },
                  },
                },
              },
            },
          },
          responses: { 201: { description: 'Đăng ký thành công' }, 400: { description: 'OTP sai hoặc dữ liệu không hợp lệ' } },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Đăng nhập bằng Email & Mật khẩu để nhận JWT Bearer Token',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email', example: 'admin@container.local' },
                    password: { type: 'string', example: '********' },
                  },
                },
              },
            },
          },
          responses: { 200: { description: 'Đăng nhập thành công, trả token + user' }, 400: { description: 'Sai thông tin đăng nhập' } },
        },
      },
      '/api/auth/guest': {
        post: {
          tags: ['Auth'],
          summary: 'Đăng nhập nhanh 1-click ở chế độ Khách (chỉ xem)',
          responses: { 200: { description: 'Trả JWT phiên Guest' } },
        },
      },
      '/api/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Lấy thông tin người dùng hiện tại và xác minh tokenVersion',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Thông tin hồ sơ và vai trò' }, 401: { description: 'Token hết hạn hoặc bị thu hồi' } },
        },
      },
      '/api/device-data': {
        post: {
          tags: ['Telemetry'],
          summary: 'ESP32 gửi gói tin cảm biến thời gian thực (phát ngay qua Socket.IO + lưu Redis/MongoDB)',
          security: [{ DeviceApiKey: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/TelemetryPayload' } } },
          },
          responses: { 201: { description: 'Tiếp nhận và phát sóng thành công' }, 401: { description: 'Sai X-API-Key' } },
        },
      },
      '/api/device-data/latest': {
        get: {
          tags: ['Telemetry'],
          summary: 'Lấy mẫu cảm biến mới nhất của 1 thiết bị (ưu tiên Redis Cache)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'deviceId', in: 'query', required: true, schema: { type: 'string', example: 'EEE01' } }],
          responses: { 200: { description: 'Dữ liệu cảm biến mới nhất' }, 403: { description: 'Không có quyền xem xe này' } },
        },
      },
      '/api/device-data/all': {
        get: {
          tags: ['Telemetry'],
          summary: 'Lấy dữ liệu mới nhất toàn đội xe (Admin / Guest)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách telemetry toàn đội xe' } },
        },
      },
      '/api/device-data/history': {
        get: {
          tags: ['Telemetry'],
          summary: 'Truy vấn lịch sử cảm biến có hỗ trợ lọc trường nhẹ (fields=gps|env|gas|motion|security)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'deviceId', in: 'query', required: true, schema: { type: 'string', example: 'EEE01' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500, default: 50 } },
            { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
            { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
            { name: 'fields', in: 'query', schema: { type: 'string', enum: ['all', 'gps', 'env', 'gas', 'motion', 'security'] } },
          ],
          responses: { 200: { description: 'Mảng bản ghi lịch sử sắp xếp mới nhất trước' } },
        },
      },
      '/api/containers': {
        get: {
          tags: ['Containers'],
          summary: 'Danh sách tất cả container và tài xế được gán (Admin / Guest)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách container' } },
        },
        post: {
          tags: ['Containers'],
          summary: 'Tạo mới container gắn mã thiết bị ESP32 (Admin)',
          security: [{ BearerAuth: [] }],
          responses: { 201: { description: 'Đã tạo container' }, 409: { description: 'Trùng mã xe hoặc deviceId' } },
        },
      },
      '/api/containers/my': {
        get: {
          tags: ['Containers'],
          summary: 'Lấy container phân công cho tài xế đang đăng nhập',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Thông tin container phụ trách' }, 404: { description: 'Chưa gán container' } },
        },
      },
      '/api/alerts': {
        get: {
          tags: ['Alerts'],
          summary: 'Lấy danh sách cảnh báo an toàn (hỗ trợ lọc status, severity, deviceId, search)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách cảnh báo' } },
        },
      },
      '/api/alerts/summary': {
        get: {
          tags: ['Alerts'],
          summary: 'Thống kê nhanh số lượng cảnh báo theo trạng thái và mức độ nghiêm trọng',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Thống kê cảnh báo' } },
        },
      },
      '/api/road-hazards': {
        get: {
          tags: ['RoadHazards'],
          summary: 'Lấy danh sách sự cố giao thông đang hiệu lực trên tuyến',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách sự cố đường bộ' } },
        },
        post: {
          tags: ['RoadHazards'],
          summary: 'Ghim điểm sự cố giao thông mới lên bản đồ (Admin / Driver)',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/RoadHazardInput' } } },
          },
          responses: { 201: { description: 'Đã tạo sự cố và phát Socket.IO' }, 429: { description: 'Vượt giới hạn 5 điểm/tài xế' } },
        },
      },
      '/api/schedules/active': {
        get: {
          tags: ['Schedules'],
          summary: 'Danh sách chuyến hàng đang vận hành (in_progress)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách chuyến hàng đang chạy' } },
        },
      },
      '/api/maintenance': {
        get: {
          tags: ['Maintenance'],
          summary: 'Danh sách lịch bảo trì phương tiện & hiệu chuẩn cảm biến (Admin)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách phiếu bảo trì' } },
        },
      },
      '/api/chat/conversations': {
        get: {
          tags: ['Chat'],
          summary: 'Lấy danh sách hội thoại 1-1 của người dùng hiện tại',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách hội thoại' } },
        },
      },
      '/api/users': {
        get: {
          tags: ['Users & Reports'],
          summary: 'Quản trị danh sách người dùng toàn hệ thống (Admin)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Danh sách tài khoản' } },
        },
      },
      '/api/reports/overview': {
        get: {
          tags: ['Users & Reports'],
          summary: 'Tổng hợp báo cáo vận hành đội xe và cảnh báo theo khoảng thời gian (Admin)',
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Dữ liệu thống kê tổng hợp' } },
        },
      },
    },
  };
}

module.exports = { buildOpenApiSpec };
