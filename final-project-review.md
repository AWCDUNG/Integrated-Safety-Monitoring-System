# 📊 Báo Cáo Tổng Kết Kiến Trúc, Tự Động Hóa CI/CD & Hạ Tầng AWS — Integrated Safety Monitoring System

- **🌐 Hệ thống chạy thực tế 24/7 (AWS Cloud + Let's Encrypt HTTPS):** https://project-container.duckdns.org
- **📦 Kho mã nguồn & Tự động hóa CI/CD:** https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System
- **🔑 Quy mô mã nguồn hiện tại:** `51` module Backend Node.js + `78` tệp nguồn Web React 19 + `31` module Mobile Expo + `11` tệp Firmware ESP32 + `4` luồng tự động hóa GitHub Actions (`ci.yml`, `cd.yml`, `backup-s3.yml`, `dependabot.yml`).

> Toàn bộ hệ thống đã được nâng cấp từ mô hình chạy thử cục bộ (`npm run dev`) lên **kiến trúc Production hoàn chỉnh trên đám mây AWS**, đạt `0` lỗ hổng bảo mật (`npm audit --audit-level=high`), `0` lỗi/cảnh báo ESLint, **`26/26` bài kiểm thử Backend (`15` suites) + `11/11` bài kiểm thử Frontend Vitest (`2` suites)** đều PASS và mã hóa chuẩn **HTTPS TLS 1.3 + HTTP/2 + HSTS** chính chủ từ Let's Encrypt.

---

## 1. Kiến Trúc Toàn Trình Hiện Tại (End-to-End Cloud Architecture)

```mermaid
flowchart LR
    subgraph IoT["Tầng Phần Cứng & Người Dùng"]
        ESP["Mạch ESP32 FreeRTOS (7 Cảm Biến)"]
        WEB["Web Dashboard (React 19 SPA)"]
        MOB["Mobile App (React Native + Expo 58)"]
    end

    subgraph AWS["Đám Mây AWS EC2 ap-southeast-2 (Ubuntu 26.04.1 + Docker)"]
        NGX["NGINX Reverse Proxy (:80 & :443 TLS 1.3 + HSTS)"]
        API["Backend Node.js 24 + Express 5 + Socket.IO (:3000 nội bộ)"]
        RDS["Redis 8 (Lua Rate Limit + Cache + Socket Adapter)"]
    end

    subgraph Data["Tầng Lưu Trữ & Sao Lưu"]
        MDB["MongoDB Atlas (Dữ liệu nóng · TTL 30d/90d)"]
        S3["Amazon S3 (Bản nén Gzip .ndjson.gz · AES-256)"]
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

## 2. Chi Tiết Các Hạng Mục Đã Xây Dựng & Nâng Cấp

### 🎨 Hạng mục 1: Nâng cấp Trung tâm Điều hành Web, Định tuyến An toàn & Giao tiếp
- **Bản đồ điều hành toàn màn hình (`Command Center`):** Tái cấu trúc [DashboardMap.jsx](container-monitor-new/src/pages/dashboard/components/DashboardMap.jsx), [CommandCenter.jsx](container-monitor-new/src/pages/dashboard/components/CommandCenter.jsx), [VehicleStrip.jsx](container-monitor-new/src/pages/dashboard/components/VehicleStrip.jsx) và [SensorWidgets.jsx](container-monitor-new/src/pages/dashboard/components/SensorWidgets.jsx) theo phong cách trung tâm vận hành hiện đại, hỗ trợ giao diện Sáng/Tối.
- **Thuật toán Tìm đường Kép cho Hàng hóa Nguy hiểm (`A -> B`):**
  - Hỗ trợ song song chế độ **Đường ngắn nhất** (Xanh Google Maps `#1a73e8`) và **Ít nguy hiểm nhất** (Xanh ngọc lục bảo `#10b981` — chấm điểm `0–100` tránh khu vực có cảnh báo cháy/gas/va đập, hẻm hẹp, cua gấp kèm bộ lọc chống đi vòng giả tạo) tại [safeRouting.js](container-monitor-new/src/lib/safeRouting.js), [useSafeRoutePlanner.js](container-monitor-new/src/hooks/useSafeRoutePlanner.js), [RoutePlannerMapLayer.jsx](container-monitor-new/src/components/map/RoutePlannerMapLayer.jsx) và [RoutePlannerPanel.jsx](container-monitor-new/src/components/map/RoutePlannerPanel.jsx).
- **5 Chuyên trang Giám sát Chuyên sâu:** Đồng bộ [EnvironmentPage.jsx](container-monitor-new/src/pages/environment/EnvironmentPage.jsx), [GasMonitorPage.jsx](container-monitor-new/src/pages/gas/GasMonitorPage.jsx), [SecurityPage.jsx](container-monitor-new/src/pages/security/SecurityPage.jsx), [MotionPage.jsx](container-monitor-new/src/pages/motion/MotionPage.jsx), [GPSTrackingPage.jsx](container-monitor-new/src/pages/gps/GPSTrackingPage.jsx) cùng biểu đồ SVG [LineChart.jsx](container-monitor-new/src/components/ui/LineChart.jsx) và [MonitorWidgets.jsx](container-monitor-new/src/components/ui/MonitorWidgets.jsx).
- **Hệ thống Nhắn tin điều hành 1-1 (`Messenger UI`):** Sửa triệt để lỗi xung đột trường mảng `$all` của MongoDB (`code 54`) khi tạo phòng chat mới bằng khóa vô hướng chuẩn hóa `pairKey` (`unique + sparse`) trong [conversation.js](backend/src/models/conversation.js) và [chatCtrl.js](backend/src/controllers/chatCtrl.js), kết hợp tối ưu giao diện [ChatPage.jsx](container-monitor-new/src/pages/chat/ChatPage.jsx).

### 🛡️ Hạng mục 2: Gia cố Bảo mật, Phân quyền RBAC 3 cấp & Kiểm thử Tự động
- **Mô hình Phân quyền 3 vai trò (`Admin`, `Driver`, `Guest`):**
  - Chuyển đổi từ cấu trúc `Admin/Manager/Driver` sang **`Admin cao nhất`** (toàn quyền hệ thống), **`Tài xế (Driver)`** (xem & xử lý phạm vi xe được gán), và **`Khách (Guest)`** (chỉ xem toàn đội xe & nhắn tin hỗ trợ), kèm cơ chế tự động chuyển đổi tài khoản `Manager` cũ sang `Guest` tại [seedRoles.js](backend/src/scripts/seedRoles.js).
  - Hỗ trợ **Đăng ký OTP Email** cho cả `Driver` và `Guest` (`REGISTERABLE_ROLES=Driver,Guest`, chặn đăng ký `Admin`) cùng **Nút vào nhanh 1-click chế độ Khách** (`POST /api/auth/guest`) trên cả Web ([LoginPage.jsx](container-monitor-new/src/pages/auth/LoginPage.jsx)) và Mobile ([LoginScreen.js](container-monitor-mobile/src/screens/auth/LoginScreen.js)).
- **Vá triệt để 100% lỗ hổng thư viện (`npm audit: 0 vulnerabilities`):** Nâng cấp `nodemailer` v10 cho [backend/package.json](backend/package.json) và khóa bản vá `ws` bằng `overrides` trong [container-monitor-new/package.json](container-monitor-new/package.json).
- **Các chốt chặn an ninh cốt lõi:**
  - So sánh hằng số thời gian (`timingSafeEqual`) chống dò khóa phần cứng `X-API-Key` tại [apiKey.js](backend/src/middlewares/apiKey.js).
  - Kiểm tra chữ ký nhị phân **Magic Bytes** tệp tải lên chống giả mạo mã độc XSS tại [uploadCtrl.js](backend/src/controllers/uploadCtrl.js).
  - Khóa chống spam đăng nhập/OTP/API bằng tập lệnh **Atomic Lua trên Redis** tại [rateLimiter.js](backend/src/middlewares/rateLimiter.js).
  - Bảo toàn giá trị `null` trung thực khi cảm biến DHT11 lỗi (không ép sai về `0°C`) tại [deviceDataCtrl.js](backend/src/controllers/deviceDataCtrl.js).
- **26/26 Bài kiểm thử Backend (`15 Suites`) + 11/11 Bài kiểm thử Frontend Vitest (`2 Files`):** Bao phủ cú pháp, bảo mật JWT/API Key/Upload, RBAC 3 cấp, cảm biến, Chat `pairKey`, chữ ký AWS S3 SigV4, Pino redaction, Prometheus `/metrics` & `metricsAuth` tại [backend.test.js](backend/tests/backend.test.js), cùng thuật toán định tuyến an toàn [safeRouting.test.js](container-monitor-new/tests/safeRouting.test.js) và ngưỡng cảnh báo [thresholdsAndCsv.test.js](container-monitor-new/tests/thresholdsAndCsv.test.js).

### 🐳 Hạng mục 3: Đóng gói Multi-Stage Docker & Trạm gác NGINX HTTPS (TLS 1.3)
- **Đóng gói chuẩn Production:**
  - [backend/Dockerfile](backend/Dockerfile): Ảnh nền `node:24-bookworm-slim`, chạy tiến trình dưới quyền người dùng giới hạn `USER node` (non-root) kèm `HEALTHCHECK`.
  - [container-monitor-new/Dockerfile](container-monitor-new/Dockerfile): Build 2 tầng (Node 24 biên dịch Vite 8 -> chuyển sang `nginx:alpine` siêu nhẹ).
  - Tách biệt rõ [docker-compose.yml](docker-compose.yml) (phát triển/LAN) và [docker-compose.prod.yml](docker-compose.prod.yml) (máy chủ AWS EC2).

### 📡 Hạng mục 4: Observability (`pino` + Prometheus `/metrics`) & Mở rộng đa tiến trình (`@socket.io/redis-adapter`)
- **Structured JSON Logging ([logger.js](backend/src/utils/logger.js)):** Chuẩn hóa toàn bộ log hệ thống sang JSON bằng **`pino`**, gắn mã truy vết **`X-Request-Id`** cho từng HTTP request và tự động che giấu (**redact**) `Authorization`, `X-API-Key`, `password`, `token`, `otp` khỏi log Docker.
- **Giám sát hiệu năng Prometheus ([metrics.js](backend/src/services/metrics.js) + [metricsAuth.js](backend/src/middlewares/metricsAuth.js)):** Cung cấp endpoint **`/metrics`** và **`/api/metrics`** (định dạng `@prometheus-io/client`) đo lưu lượng HTTP, histogram thời gian phản hồi, số gói telemetry ESP32 (`iot_telemetry_ingested_total`), số cảnh báo (`iot_alerts_triggered_total`), kết nối Socket.IO và trạng thái sống MongoDB/Redis — đồng thời chặn truy cập công cộng qua NGINX khi thiếu `METRICS_TOKEN` hoặc JWT `Admin`.
- **Sẵn sàng mở rộng ngang (`Horizontal Scaling`):** Tích hợp **`@socket.io/redis-adapter`** ([redis.js](backend/src/config/redis.js)) và đồng bộ trạng thái `onlineUsers` qua Redis Set ([socketHandlers.js](backend/src/services/socketHandlers.js)), kèm dọn trạng thái an toàn khi tắt server (`cleanupInstancePresence`), tự động fallback về bộ nhớ cục bộ nếu Redis tạm ngắt.

---

## 3. Tự Động Hóa Quy Trình CI/CD (GitHub Actions & GHCR)

Để loại bỏ thao tác build/deploy thủ công dễ gây sai sót và đảm bảo mã lỗi không bao giờ ảnh hưởng đến hệ thống đang vận hành ngoài Internet, dự án thiết lập **4 quy trình tự động hóa khép kín** trên GitHub Actions:

### 3.1. Sơ đồ Luồng Thực thi CI/CD hai tầng (`ci.yml` → `cd.yml`)

```mermaid
flowchart TB
    PUSH["git push origin main / Pull Request"] --> S1["1. Secret & Security Scan (git ls-files chặn .env, secrets.h, *.pem)"]

    S1 --> S2A["2. Backend CI: npm ci -> npm audit -> 26/26 node:test"]
    S1 --> S2B["3. Frontend CI: npm ci -> npm audit -> ESLint -> 11/11 Vitest -> Vite 8 Build"]
    S1 --> S2C["4. Mobile CI: Kiểm tra app.json & cây module Expo/JS"]

    S2A & S2B & S2C --> S3["5. Docker Build & Live Smoke Test (--profile local-db: :80/:443 TLS 1.3 + /api/metrics guard + Redis Adapter)"]

    S3 -- "Chỉ chạy tiếp khi CI đạt 100% trên main (workflow_run)" --> CD1["CD Chặng 1: Docker Buildx Layer Cache -> Push :sha-xxxxxxx & :latest lên GHCR"]
    CD1 --> CD2{"Đã gắn Secrets VPS_HOST & VPS_SSH_KEY?"}
    CD2 -- "Chưa gắn" --> STANDBY["Chế độ Standby (Giữ pipeline Xanh)"]
    CD2 -- "Đã gắn" --> DEPLOY["CD Chặng 2: OpenSSH vào AWS EC2 -> Đồng bộ compose -> pull & up -d -> Healthcheck HTTPS -> docker image prune"]
```

### 3.2. Cơ chế kỹ thuật nổi bật trong dây chuyền CI/CD

| Workflow / Cấu hình | Sự kiện kích hoạt | Vai trò & Cơ chế đảm bảo an toàn |
|---|---|---|
| **Kiểm định Chất lượng (CI)**<br>[.github/workflows/ci.yml](.github/workflows/ci.yml) | `push` / `pull_request` (`main`, `master`, `develop`), `workflow_dispatch` | • **Quét khóa bí mật (`secret-scan`):** Chặn commit chứa `.env`, `secrets.h`, `*.pem`, `*.key`.<br>• **Kiểm tra độc lập 3 phân hệ song song:** Backend (`npm audit` + `26/26` `node:test`), Web (`npm audit` + `ESLint` + `11/11` `Vitest` + `Vite 8`), Mobile (validate JSON & mã nguồn JS).<br>• **Smoke Test tích hợp (`docker-cd-smoke`):** Dựng cụm Docker đầy đủ (`mongo`, `redis`, `backend`, `frontend`) ngay trên runner Ubuntu, gọi kiểm tra `http://127.0.0.1/api/health`, `https://127.0.0.1/api/health`, bảo vệ `401`/`200` của `/api/metrics`, log `socket_redis_adapter_attached` và header `Strict-Transport-Security`.<br>• **Tiết kiệm tài nguyên:** Dùng `cancel-in-progress: true` tự hủy lượt chạy cũ nếu dev push liên tiếp. |
| **Triển khai Tự động (CD)**<br>[.github/workflows/cd.yml](.github/workflows/cd.yml) | `workflow_run` sau khi `ci.yml` **Success** trên `main`, thẻ `v*.*.*`, `workflow_dispatch` | • **Cổng chặn an toàn (`workflow_run`):** Nếu bước CI phát hiện lỗi cú pháp, rớt test hay cảnh báo bảo mật, CD tự động không chạy.<br>• **Định danh phiên bản bất biến:** Đẩy cả Backend & Frontend image lên `ghcr.io` với hai thẻ `:latest` và `:sha-<7_ký_tự>` (hỗ trợ quay lui nhanh về commit cũ).<br>• **Triển khai không gián đoạn:** `cancel-in-progress: false` tránh ngắt giữa chừng khi đang ghi lên server; kết nối EC2 qua SSH key lưu mã hóa trong GitHub Secrets, tải image mới (`docker compose pull && up -d --remove-orphans`), kiểm tra lại `https://127.0.0.1/api/health` (tối đa 70 giây) và chạy `docker image prune -f` dọn image cũ tránh đầy ổ cứng.<br>• **Dọn khóa tức thì:** Luôn chạy bước xóa `~/.ssh/deploy_key` (`if: always()`). |
| **Sao lưu Định kỳ (S3 Backup)**<br>[.github/workflows/backup-s3.yml](.github/workflows/backup-s3.yml) | `schedule` (`0 19 * * *` UTC = `02:00` sáng VN), `workflow_dispatch` | • Trích xuất luồng MongoDB, nén `.ndjson.gz` và đẩy lên **Amazon S3 (`AES-256`)** bằng [backupMongoToS3.js](backend/src/scripts/backupMongoToS3.js), xóa tạm trên runner sau khi hoàn tất (`if: always()`). |
| **Canh gác Thư viện (Security Bot)**<br>[.github/dependabot.yml](.github/dependabot.yml) | Lịch định kỳ hằng tuần (`weekly`) | • Tự động quét bản vá bảo mật và mở Pull Request cho **6 thành phần**: `npm` (`/backend`, `/container-monitor-new`, `/container-monitor-mobile`), `docker` (`/backend`, `/container-monitor-new`) và `github-actions` (`/`). |

---

## 4. Thiết Kế và Triển Khai Hạ Tầng Đám Mây trên AWS

### 4.1. Tổng quan dịch vụ AWS và Bài toán tối ưu tài nguyên Free Tier

Hệ thống triển khai thực tế tại khu vực **Asia Pacific (Sydney — `ap-southeast-2`)** để vận hành liên tục 24/7 cho Web, Mobile App (4G) và thiết bị phần cứng ESP32:

| Dịch vụ AWS | Cấu hình triển khai thực tế | Mục đích & Giải pháp tối ưu |
|---|---|---|
| **Amazon EC2** | Phiên bản `t3.micro` (Ubuntu `26.04.1 LTS`, `20 GiB` EBS, IP công khai `15.135.189.207`) | • **Tách Build khỏi Runtime:** Không biên dịch React/Vite trên EC2 (tránh treo RAM 1 GB); chỉ kéo Image đã build từ GHCR.<br>• **Mở rộng bộ nhớ đệm:** Cấu hình thêm **`2 GB Swap File`** (`/swapfile`) làm vùng đệm an toàn cho cụm 3 container. |
| **AWS Security Group** | Mở đúng cổng `22` (SSH deploy), `80` (HTTP), `443` (HTTPS); chặn toàn bộ cổng khác | • Khóa hoàn toàn cổng `3000` (Backend) và `6379` (Redis) khỏi Internet; mọi lưu lượng người dùng buộc đi qua tường lửa **NGINX**. |
| **AWS Budgets** | Thiết lập mẫu **`Zero spend budget`** gắn email cảnh báo | • Giám sát hạn mức sử dụng miễn phí (EC2, băng thông, S3), báo động sớm ngay khi có dấu hiệu phát sinh chi phí. |
| **Amazon S3** *(tích hợp sẵn mã nguồn)* | Bucket lưu trữ đối tượng (kích hoạt khi gắn Bucket & IAM Secrets) | • Cất giữ dài hạn các bản sao lưu nén Gzip trước khi chỉ mục TTL 30 ngày trên MongoDB tự động xóa bản ghi cũ. |

### 4.2. Kiến trúc mạng nội bộ & giới hạn tài nguyên Docker trên EC2 ([docker-compose.prod.yml](docker-compose.prod.yml))

Toàn bộ cụm Production chạy trên mạng cầu nối cô lập `app-network` với chính sách bảo vệ và giới hạn phần cứng rõ ràng cho từng dịch vụ:
- **`frontend` (`nginx:alpine`):** Giới hạn `0.50` vCPU, `256 MB` RAM; dịch vụ duy nhất gắn cổng `80:80` và `443:443`; mount thư mục chứng chỉ `./certs:/etc/nginx/certs` và `certbot-webroot:/var/www/certbot`.
- **`backend` (`Node.js 24`):** Giới hạn `1.00` vCPU, `512 MB` RAM; chạy dưới quyền giới hạn `USER node`; biến môi trường production (`NODE_ENV=production`, `ALLOW_LAN_ORIGINS=false`, `REDIS_URL=redis://redis:6379`); không expose cổng ra host.
- **`redis` (`redis:latest`):** Giới hạn `0.50` vCPU, `192 MB` RAM (`--maxmemory 128mb --maxmemory-policy allkeys-lru --save 60 100`); chỉ mở nội bộ phục vụ Backend.
- **Chuẩn vận hành:** Tất cả container bật `no-new-privileges:true`, `restart: always`, log rotation (`max-size: 10m`, `max-file: 3`) và Docker Healthcheck tự động.

### 4.3. Bảo mật Kênh truyền HTTPS (SSL/TLS Termination) và Tên miền
- **SSL/TLS Termination tại NGINX ([nginx.conf](container-monitor-new/nginx.conf), [nginx-routes.snippet.conf](container-monitor-new/nginx-routes.snippet.conf)):**
  - NGINX đảm nhiệm giải mã gói tin TLS tại cổng `443` trước khi chuyển tiếp HTTP/WebSocket nội bộ sang `backend:3000` — giảm tải CPU giải mã cho Node.js và mã hóa đồng bộ 3 kênh: **Web SPA**, **REST API (`/api/*`)** và **WebSocket thời gian thực (`wss://` tại `/socket.io`)**.
  - Áp dụng chuẩn mã hóa **TLS 1.2 / TLS 1.3**, giao thức **HTTP/2**, tiêu đề bảo mật **HSTS** (`max-age=31536000; includeSubDomains`), giới hạn tốc độ truy cập biên (`auth_limit`: `10 req/phút`, `api_limit`: `30 req/s`) và `X-Content-Type-Options`, `X-Frame-Options`, `Permissions-Policy`.
- **Tên miền động DuckDNS & Chứng chỉ Let's Encrypt tự động gia hạn:**
  - Sử dụng tên miền `project-container.duckdns.org` trỏ về EC2 (`15.135.189.207`), xác thực qua giao thức **ACME HTTP-01 (`^~ /.well-known/acme-challenge/`)** bằng **Certbot** để nhận chứng chỉ tin cậy toàn cầu từ **Let's Encrypt** (kèm tác vụ `/etc/cron.weekly/renew-letsencrypt-container` tự động gia hạn và reload NGINX hằng tuần).
  - **Cơ chế cổng kép thông minh:** Tên miền `*.duckdns.org` trên cổng `:80` tự động chuyển hướng `301` sang `https://` cho trình duyệt Web/Mobile (cho phép trình duyệt cấp quyền định vị GPS), trong khi cổng `:80` mặc định vẫn giữ mở cho IP trần để vi điều khiển **ESP32** thử nghiệm gửi HTTP nhẹ nhàng. Script [40-init-ssl.sh](container-monitor-new/40-init-ssl.sh) & [genFallbackCert.mjs](container-monitor-new/scripts/genFallbackCert.mjs) tự tạo chứng chỉ X.509v3 dự phòng nếu chạy ở môi trường local/CI chưa mount chứng chỉ thật.

### 4.4. Lưu trữ phân tầng & Sao lưu lạnh Amazon S3 (`AWS4-HMAC-SHA256`)
- **Bài toán đánh đổi:** Dữ liệu cảm biến ([deviceData.js](backend/src/models/deviceData.js)) và tin nhắn ([message.js](backend/src/models/message.js)) đặt **TTL Index 30 ngày**, cảnh báo ([alert.js](backend/src/models/alert.js)) đặt **TTL 90 ngày** để giữ MongoDB Atlas nhẹ và truy vấn nhanh.
- **Giải pháp sao lưu không phụ thuộc gói ngoài ([backupMongoToS3.js](backend/src/scripts/backupMongoToS3.js)):**
  - Đọc tuần tự dữ liệu qua MongoDB **Streaming Cursor** (không nạp toàn DB vào RAM), bảo toàn kiểu BSON (`$oid`, `$date`, `$binary`) theo chuẩn Extended JSON, nén tối đa `zlib` thành `.ndjson.gz` kèm mã băm toàn vẹn **SHA-256**.
  - Tự cài đặt quy trình ký chuẩn **AWS Signature Version 4 (`AWS4-HMAC-SHA256`)** hoàn toàn bằng `node:crypto` gốc (tránh cài AWS SDK nặng và giữ `0` lỗ hổng `npm audit`), đẩy qua `HTTPS PUT` kèm mã hóa phía máy chủ **`AES-256`** lên Amazon S3.

### 4.5. Tổng hợp Mô hình Bảo mật Đa tầng (Defense-in-Depth)

| Tầng bảo vệ | Cơ chế triển khai thực tế |
|---|---|
| **1. Tường lửa Đám mây** | **AWS Security Group** khóa toàn bộ cổng ngoài trừ `22`, `80`, `443`. |
| **2. Biên mạng NGINX** | **TLS 1.3 + HTTP/2 + HSTS**, Rate Limit biên, chặn truy cập file ẩn `/.`. |
| **3. Cô lập Container** | Mạng Docker kín `app-network`, `USER node` (non-root), `no-new-privileges:true`. |
| **4. Ứng dụng & Dữ liệu** | `JWT HS256`, `bcryptjs`, RBAC 3 cấp (`Admin/Driver/Guest`), `timingSafeEqual` cho `X-API-Key`, kiểm tra nhị phân **Magic Bytes** tệp tải lên, Atomic **Lua Rate Limit** trên Redis. |
| **5. Tài chính & Vận hành** | **AWS Budgets (`Zero spend`)**, tự động quét lỗ hổng **Dependabot**, kiểm thử `26/26` Backend + `11/11` Frontend Vitest + Smoke Test `/api/metrics` trước mọi lần triển khai CD. |

---

## 5. Điểm Nhấn Kỹ Thuật Đắt Giá Khi Thuyết Trình / Bảo Vệ Đồ Án

1. **Tách Build khỏi VPS miễn phí:** Tận dụng GitHub Actions đóng gói Image đẩy lên `ghcr.io`, kết hợp `2 GB Swap` giúp máy chủ AWS EC2 `t3.micro` (1 GB RAM) vận hành ổn định 3 container mà không bao giờ treo máy khi cập nhật.
2. **An toàn triển khai hai tầng (`ci.yml` -> `cd.yml`):** Code mới bắt buộc vượt qua quét bảo mật, `npm audit`, `37` bài test tự động (`26` Backend + `11` Frontend Vitest) và Smoke Test Docker trước khi tự động cập nhật sang AWS; mỗi bản phát hành đều lưu tag theo commit (`:sha-*`) để dễ quay lui.
3. **Lưu trữ phân tầng nóng/lạnh:** Kết hợp chỉ mục tự dọn **TTL 30 ngày** trên MongoDB (tối ưu hiệu năng truy vấn) với luồng **Sao lưu nén Gzip mã hóa `AES-256` bằng chữ ký `AWS4-HMAC-SHA256` sang Amazon S3** (lưu trữ lịch sử dài hạn, 0 thư viện ngoài).
4. **Cổng kép thông minh trên NGINX:** Ép `https://project-container.duckdns.org` cho Web/Mobile (bắt buộc để mở khóa GPS trình duyệt và WebSocket `wss://`), đồng thời giữ cổng `:80` cho giai đoạn kiểm thử phần cứng ESP32 trước khi chuyển sang `WiFiClientSecure`.

---

## 6. Hạng Mục Chờ Thực Nghiệm Phần Cứng & Kích Hoạt S3 Thực Tế

Hệ thống phần mềm, giao diện, phân quyền, bảo mật và đám mây AWS EC2 đã hoàn thiện khép kín và đang vận hành thực tế tại **https://project-container.duckdns.org**. Hai đầu việc tiếp theo tùy theo tiến độ thực nghiệm của bạn:
1. **Khi lắp xong mạch phần cứng ESP32 (`test_project/`):** Tạo `secrets.h` trỏ `SERVER_URL` tới máy chủ AWS cùng khóa `DEVICE_API_KEY` khớp với `backend/.env` trên EC2; sau khi kiểm tra ổn định có thể nâng cấp `HTTPClient` sang `WiFiClientSecure` qua `https://project-container.duckdns.org`.
2. **Khi muốn kích hoạt lưu trữ sao lưu thực tế lên Amazon S3:** Tạo 1 S3 Bucket trên AWS Console và điền 5 GitHub Secrets (`BACKUP_MONGODB_URI`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`) để workflow [backup-s3.yml](.github/workflows/backup-s3.yml) đẩy tệp `.ndjson.gz` hằng đêm vào kho S3.
