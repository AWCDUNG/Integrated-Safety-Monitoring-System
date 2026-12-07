# 📊 Tổng Kết & Đánh Giá Toàn Diện Dự Án — Integrated Safety Monitoring System

- **🌐 Hệ thống chạy thực tế 24/7 (AWS Cloud):** https://project-container.duckdns.org
- **📦 Kho mã nguồn & CI/CD:** https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System
- **🔑 Quy mô mã nguồn hiện tại:** `48` module Backend Node.js + `77` tệp giao diện Web React 19 + `31` module Mobile Expo + `11` tệp Firmware ESP32 + `3` luồng tự động hóa đám mây.

> [!IMPORTANT]
> Toàn bộ dự án đã chuyển mình từ mô hình chạy thử cục bộ (`npm run dev`) sang **kiến trúc Production thực thụ trên hạ tầng đám mây AWS**, đạt `0` lỗ hổng bảo mật (`npm audit`), `0` lỗi/cảnh báo ESLint, `16/16` bài kiểm thử tự động PASS và mã hóa chuẩn **HTTPS TLS 1.3 + HTTP/2** chính chủ từ Let's Encrypt.

---

## 1. Kiến Trúc Toàn Trình Hiện Tại (End-to-End Cloud Architecture)

```mermaid
flowchart LR
    subgraph IoT["Tầng Phần Cứng & Người Dùng"]
        ESP["Mạch ESP32 FreeRTOS (7 Cảm Biến)"]
        WEB["Trình Duyệt Web (React 19 SPA)"]
        MOB["Ứng Dụng Di Động (React Native Expo)"]
    end

    subgraph AWS["Đám Mây AWS EC2 (Ubuntu + Docker Compose Prod)"]
        NGX["NGINX Reverse Proxy (:80 & :443 TLS 1.3 + HSTS)"]
        API["Backend Node.js 20 + Express 5 + Socket.IO (:3000 nội bộ)"]
        RDS["Redis 8 (Lua Rate Limit + Cache + OTP)"]
    end

    subgraph Data["Tầng Lưu Trữ & Sao Lưu"]
        MDB["MongoDB Atlas (Dữ liệu nóng + TTL 30 ngày)"]
        S3["Amazon S3 (Bản nén Gzip .ndjson.gz mã hóa AES-256)"]
    end

    subgraph DevOps["Dây Chuyền Tự Động GitHub Actions"]
        CI["ci.yml (5 Bước Kiểm Định & Smoke Test)"]
        CD["cd.yml (Đóng gói GHCR & SSH Rolling Update)"]
        BKP["backup-s3.yml (Hẹn giờ 02:00 sáng hằng ngày)"]
    end

    WEB -- "HTTPS / WSS (:443)" --> NGX
    MOB -- "HTTPS / WSS (:443)" --> NGX
    ESP -- "HTTP X-API-Key (:80)" --> NGX
    NGX -- "Mạng kín app-network" --> API
    API <--> RDS
    API <--> MDB
    CI -- "Pass 100%" --> CD
    CD -- "Docker Pull & Up -d" --> AWS
    BKP -- "SigV4 Streaming Dump" --> S3
    MDB -. "Trích xuất trước hạn xóa 30 ngày" .-> BKP
```

---

## 2. Chi Tiết Những Gì Đã Xây Dựng & Nâng Cấp

### 🎨 Hạng mục 1: Nâng cấp Trung tâm Điều hành Web & Định tuyến Lộ trình An toàn
- **Bản đồ điều hành toàn màn hình (`Command Center`):** Tái cấu trúc [DashboardMap.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/dashboard/DashboardMap.jsx), [CommandCenter.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/dashboard/CommandCenter.jsx), [VehicleStrip.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/dashboard/VehicleStrip.jsx) và [SensorWidgets.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/dashboard/SensorWidgets.jsx) theo phong cách bảng điều khiển hiện đại, tương thích cả giao diện Sáng và Tối.
- **Thuật toán Tìm đường Kép cho Hàng hóa Nguy hiểm (`A -> B`):**
  - Chế độ **Đường ngắn nhất** (Xanh Google Maps `#1a73e8`) và chế độ **Ít nguy hiểm nhất** (Xanh ngọc lục bảo `#10b981` — chấm điểm né khu dân cư đông đúc, cua gấp, đường hẹp kèm bộ lọc chống vòng lặp đường vòng vô lý) tại [safeRouting.js](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/utils/safeRouting.js), [useSafeRoutePlanner.js](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/hooks/useSafeRoutePlanner.js), [RoutePlannerMapLayer.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/dashboard/RoutePlannerMapLayer.jsx) và [RoutePlannerPanel.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/dashboard/RoutePlannerPanel.jsx).
- **5 Chuyên trang Giám sát Chuyên sâu luôn hiển thị trực quan (kể cả khi chưa phát sinh mẫu):**
  - Hoàn thiện đồng bộ [EnvironmentPage.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/pages/EnvironmentPage.jsx), [GasMonitorPage.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/pages/GasMonitorPage.jsx), [SecurityPage.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/pages/SecurityPage.jsx), [MotionPage.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/pages/MotionPage.jsx), [GPSTrackingPage.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/pages/GPSTrackingPage.jsx) cùng hệ thống biểu đồ SVG [LineChart.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/charts/LineChart.jsx) và [MonitorWidgets.jsx](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/src/components/common/MonitorWidgets.jsx).

### 🛡️ Hạng mục 2: Gia cố Bảo mật, Hiệu năng Backend & Kiểm thử Tự động
- **Vá triệt để 100% lỗ hổng thư viện (`20 -> 0 vulnerabilities`):** Nâng cấp `nodemailer` v10 cho [backend/package.json](file:///c:/Code/MERN/Test/Grand2/backend/package.json) và khóa bản vá `ws` an toàn bằng `overrides` trong [container-monitor-new/package.json](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/package.json) mà không làm hạ cấp `socket.io-client`.
- **Tối ưu cơ sở dữ liệu Mongoose:** Loại bỏ lỗi trùng lặp chỉ mục mảng đa khóa và thiết lập compound index `{ participants: 1, updatedAt: -1 }` trong [conversation.js](file:///c:/Code/MERN/Test/Grand2/backend/src/models/conversation.js).
- **Các chốt chặn an ninh cốt lõi:**
  - So sánh hằng số thời gian (`timingSafeEqual`) chống dò khóa phần cứng `X-API-Key` tại [apiKey.js](file:///c:/Code/MERN/Test/Grand2/backend/src/middlewares/apiKey.js).
  - Kiểm tra chữ ký nhị phân **Magic Bytes** tệp tải lên chống giả mạo mã độc XSS tại [uploadCtrl.js](file:///c:/Code/MERN/Test/Grand2/backend/src/controllers/uploadCtrl.js).
  - Khóa chống spam đăng nhập/API bằng tập lệnh **Atomic Lua trên Redis** tại [rateLimiter.js](file:///c:/Code/MERN/Test/Grand2/backend/src/middlewares/rateLimiter.js).
  - Bảo toàn giá trị `null` trung thực khi cảm biến DHT11 mất tín hiệu (không ép sai về `0°C`) tại [deviceDataCtrl.js](file:///c:/Code/MERN/Test/Grand2/backend/src/controllers/deviceDataCtrl.js).
- **16/16 Bài kiểm thử tự động (`10 Suites`):** Xây dựng bộ test tích hợp không phụ thuộc mạng ngoài tại [backend.test.js](file:///c:/Code/MERN/Test/Grand2/backend/tests/backend.test.js).
- **Canh gác lỗ hổng hằng tuần:** Cấu hình robot [dependabot.yml](file:///c:/Code/MERN/Test/Grand2/.github/dependabot.yml) tự động quét cả 6 thành phần (Backend, Web, Mobile, 2 Dockerfiles và GitHub Actions).

### 🐳 Hạng mục 3: Đóng gói Multi-Stage Docker & Trạm gác NGINX HTTPS (TLS 1.3)
- **Đóng gói 1 lệnh chạy ngay không cần `npm run dev`:**
  - [backend/Dockerfile](file:///c:/Code/MERN/Test/Grand2/backend/Dockerfile) chạy dưới quyền người dùng giới hạn `USER node` (non-root) kèm `HEALTHCHECK`.
  - [container-monitor-new/Dockerfile](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/Dockerfile) đóng gói 2 tầng (Node 20 biên dịch Vite 8 -> chuyển sang `nginx:alpine` siêu nhẹ).
  - Tách biệt rõ [docker-compose.yml](file:///c:/Code/MERN/Test/Grand2/docker-compose.yml) (cho máy cá nhân/LAN) và [docker-compose.prod.yml](file:///c:/Code/MERN/Test/Grand2/docker-compose.prod.yml) (cho máy chủ đám mây AWS — khóa kín cổng `3000` và `6379` trong mạng nội bộ `app-network`).
- **SSL/TLS Termination chuẩn công nghiệp:**
  - Cấu hình [nginx.conf](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/nginx.conf) và [nginx-routes.snippet.conf](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/nginx-routes.snippet.conf) hỗ trợ **HTTP/2 + TLS 1.2/1.3 + HSTS + Rate Limiting + Security Headers**.
  - Tự động khởi tạo chứng chỉ dự phòng ở môi trường cục bộ qua [genFallbackCert.mjs](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/scripts/genFallbackCert.mjs) & [40-init-ssl.sh](file:///c:/Code/MERN/Test/Grand2/container-monitor-new/40-init-ssl.sh), đồng thời nạp chứng chỉ **Let's Encrypt** chính thức kèm lịch tự động gia hạn hằng tuần cho tên miền `https://project-container.duckdns.org`.

### ☁️ Hạng mục 4: Dây chuyền CI/CD Tự động & Hạ tầng AWS (EC2 + S3)
| Quy trình tự động | Tệp cấu hình | Nhiệm vụ thực hiện |
|---|---|---|
| **1. Kiểm định Chất lượng (CI)** | [ci.yml](file:///c:/Code/MERN/Test/Grand2/.github/workflows/ci.yml) | Quét lộ khóa bí mật -> `npm audit` + 16 bài test Backend -> ESLint + Build Vite 8 -> Kiểm tra Mobile Expo -> Dựng thử cụm Docker kiểm tra sống cả cổng `:80` và HTTPS `:443`. |
| **2. Tự động Triển khai (CD)** | [cd.yml](file:///c:/Code/MERN/Test/Grand2/.github/workflows/cd.yml) | Chỉ kích hoạt khi CI vượt qua 100% -> Đóng gói & xuất bản 2 Image lên kho **GHCR (`ghcr.io`)** -> Tự động SSH vào máy chủ **AWS EC2**, kéo bản mới, kiểm tra `/api/health` và dọn rác ổ cứng. |
| **3. Sao lưu Định kỳ (S3 Backup)** | [backup-s3.yml](file:///c:/Code/MERN/Test/Grand2/.github/workflows/backup-s3.yml) & [backupMongoToS3.js](file:///c:/Code/MERN/Test/Grand2/backend/src/scripts/backupMongoToS3.js) | Tự động chạy lúc 02:00 sáng hằng ngày -> Đọc luồng dữ liệu MongoDB trước mốc tự xóa TTL 30 ngày -> Nén Gzip `.ndjson.gz` -> Ký chuẩn `AWS4-HMAC-SHA256` tải lên **Amazon S3 (`AES-256`)**. |
| **4. Bảo vệ Chi phí Đám mây** | AWS Console (`ap-southeast-2`) | Khởi tạo máy chủ `t3.micro` (kèm 2GB Swap chống tràn RAM) + Tường lửa Security Group + Khóa cảnh báo **Zero Spend Budget (\$0)**. |

---

## 3. Điểm Nhấn Kỹ Thuật Đắt Giá Khi Thuyết Trình / Bảo Vệ Đồ Án

> [!TIP]
> Khi trình bày trước hội đồng hoặc nhà tuyển dụng, bạn có thể nhấn mạnh **4 quyết định kiến trúc thực tế** sau đây để ghi điểm tuyệt đối:
> 1. **Không biên dịch trên VPS giá rẻ:** Tận dụng máy chủ GitHub Actions build sẵn Image đẩy lên `ghcr.io`, máy chủ AWS EC2 `t3.micro` chỉ tải gói nén về chạy trong vài giây nên không bao giờ treo RAM.
> 2. **Giải bài toán giới hạn 512MB của MongoDB Atlas:** Kết hợp chỉ mục tự dọn **TTL 30 ngày** trên MongoDB (giữ truy vấn tức thì) với luồng **Sao lưu nén Gzip sang Amazon S3** (giữ lịch sử điều tra sự cố dài hạn).
> 3. **Cổng kép thông minh trên NGINX:** Tên miền công cộng `project-container.duckdns.org` tự động ép sang **HTTPS TLS 1.3** cho trình duyệt Web/Mobile (mở khóa định vị GPS trình duyệt), trong khi cổng `:80` qua IP vẫn mở sẵn để vi điều khiển **ESP32** gửi gói tin nhẹ nhàng trong giai đoạn thử nghiệm phần cứng.
> 4. **Bảo mật đa tầng (Defense-in-Depth):** Tường lửa AWS Security Group -> NGINX Rate Limit & HSTS -> Redis Atomic Lua Limiter -> Constant-time `X-API-Key` & Magic Bytes Upload -> Container Non-Root.

---

## 4. Hạng Mục Duy Nhất Còn Chờ Thực Nghiệm Phần Cứng Tiếp Theo

Hệ thống phần mềm, giao diện, bảo mật và đám mây đã hoàn thiện khép kín **100%**. Khi bạn lắp ráp xong mạch phần cứng thực tế trong thư mục `test_project/`:
1. Tạo tệp `secrets.h` cho mạch ESP32 trỏ `SERVER_URL` tới `http://15.135.189.207/api/device-data` cùng khóa `DEVICE_API_KEY` khớp với máy chủ AWS.
2. Sau khi xác nhận 7 cảm biến bắn dữ liệu thực tế mượt mà lên trang https://project-container.duckdns.org, nếu muốn nâng cấp nốt đường truyền phần cứng sang mã hóa TLS thì chuyển `HTTPClient` trên ESP32 sang `WiFiClientSecure`.
