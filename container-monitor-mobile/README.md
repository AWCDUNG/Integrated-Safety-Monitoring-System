# Container Monitor Mobile App 🚛📱

Ứng dụng di động giám sát thùng hàng container thời gian thực (IoT Telemetry & Alerts) xây dựng bằng **React Native (Expo)**, kết nối trực tiếp với backend **Node.js / Express / MongoDB / Socket.IO**.

---

## 🏗️ Cấu trúc thư mục

```text
container-monitor-mobile/
├── src/
│   ├── api/
│   │   ├── client.js          # Axios client tự động gắn JWT Token & bắt lỗi 401
│   │   ├── authApi.js         # API Đăng nhập, đăng xuất, lấy thông tin user
│   │   └── containerApi.js    # API lấy danh sách container, telemetry, cảnh báo
│   ├── config/
│   │   └── index.js           # Cấu hình IP máy chủ backend (BASE_URL & SOCKET_URL)
│   ├── context/
│   │   ├── AuthContext.js     # Quản lý phiên đăng nhập và lưu JWT vào AsyncStorage
│   │   └── SocketContext.js   # Kết nối Socket.IO thời gian thực nhận telemetry & alerts
│   ├── navigation/
│   │   ├── AppNavigator.js    # Điều hướng chính (chuyển đổi giữa Login và Main Tabs)
│   │   └── TabNavigator.js    # Thanh điều hướng Bottom Tabs (Tổng quan, Container, Cảnh báo, Tài khoản)
│   └── screens/
│       ├── auth/
│       │   └── LoginScreen.js          # Màn hình đăng nhập tài khoản
│       ├── dashboard/
│       │   └── DashboardScreen.js      # Màn hình tổng quan & kim đo cảm biến Real-time
│       ├── containers/
│       │   ├── ContainerListScreen.js   # Danh sách các container đang theo dõi
│       │   └── ContainerDetailScreen.js # Chi tiết container & dữ liệu cảm biến
│       ├── alerts/
│       │   └── AlertListScreen.js      # Danh sách cảnh báo sự cố (khí gas, nhiệt độ, rung lắc)
│       └── profile/
│           └── ProfileScreen.js        # Thông tin tài khoản & nút đăng xuất
├── App.js                             # Root component khởi tạo Context & Provider
├── app.json                           # Cấu hình Expo
└── package.json                       # Danh sách thư viện
```

---

## 🚀 Hướng dẫn chạy ứng dụng

### 1. Kiểm tra cấu hình IP Backend
Mở file [src/config/index.js](file:///c:/Code/MERN/Test/Grand2/container-monitor-mobile/src/config/index.js):
* Đảm bảo `BASE_URL` khớp với địa chỉ IPv4 máy tính của bạn (đang để mặc định: `http://10.116.160.8:3000`).
* Điện thoại và máy tính chạy backend **phải cùng kết nối 1 mạng WiFi**.

### 2. Khởi động ứng dụng
Mở terminal tại thư mục `container-monitor-mobile`:
```bash
cd container-monitor-mobile
npm start
```

### 3. Xem ứng dụng trên điện thoại thật
1. Tải ứng dụng **Expo Go** trên [Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent) (Android) hoặc [App Store](https://apps.apple.com/app/expo-go/id982107779) (iOS).
2. Dùng camera điện thoại (iOS) hoặc ứng dụng Expo Go (Android) quét **mã QR** hiển thị trên terminal.
3. Ứng dụng sẽ tự động tải và hiển thị ngay trên điện thoại!
