# Integrated Safety Monitoring System

[![CI/CD Quality, Docker & Smoke Test](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/ci.yml/badge.svg)](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/ci.yml)
[![CD — Publish GHCR & Auto-Deploy VPS](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/cd.yml/badge.svg)](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/cd.yml)
[![Backup — Daily MongoDB to AWS S3](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/backup-s3.yml/badge.svg)](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/backup-s3.yml)

🌐 **Live Production Demo (AWS EC2 + Let's Encrypt HTTPS/HTTP2):** [https://project-container.duckdns.org](https://project-container.duckdns.org)

Hệ thống IoT giám sát an toàn toàn diện cho phương tiện container vận chuyển hàng hóa nguy hiểm theo thời gian thực (**ESP32 Firmware + Node.js/Express 5 + Socket.IO + Redis + MongoDB + React 19 Web Dashboard + React Native/Expo Mobile App**).

## Kiến trúc hệ thống

- **`test_project/`** — Firmware vi điều khiển **ESP32** (FreeRTOS đa luồng đọc 7 kênh cảm biến: DHT11, MQ-2 LPG, MQ-7 CO, lửa hồng ngoại, cường độ sáng cửa thùng, gia tốc nghiêng/va đập MPU6050 và định vị GPS NEO-6M).
- **`backend/`** — Máy chủ **Node.js 20 + Express 5 + Socket.IO 4.8 + Mongoose + Redis** (xác thực JWT HS256, phân quyền RBAC `Admin/Manager/Driver`, xác thực phần cứng constant-time `X-API-Key`, chống spam cảnh báo bằng Redis cooldown, quản lý Container/Tài xế/Lịch trình/Bảo trì/Báo cáo/Chat).
- **`container-monitor-new/`** — Trung tâm điều hành Web (**React 19 + Vite 8 + Tailwind CSS v4 + TanStack Router + Leaflet**) kèm định tuyến lộ trình an toàn A → B và giao diện Sáng/Tối.
- **`container-monitor-mobile/`** — Ứng dụng di động (**React Native + Expo**) dành cho Tài xế và Quản lý theo dõi trực tuyến.
- **`docker-compose.yml` & `.github/workflows/ci.yml`** — Đóng gói **Multi-stage Docker + NGINX Reverse Proxy** và quy trình **CI/CD GitHub Actions** tự động kiểm thử & chạy Smoke Test toàn cụm.

## Khởi chạy nhanh bằng Docker (Khuyên dùng)

1. Tạo tệp biến môi trường cho Backend từ tệp mẫu:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Khởi chạy toàn bộ cụm dịch vụ (`NGINX + Web + Backend + Redis`):
   ```bash
   docker compose up -d --build
   ```
   *(Nếu muốn chạy kèm cả MongoDB cục bộ offline không dùng Atlas: `docker compose --profile local-db up -d --build`)*
3. Mở trình duyệt tại **`http://localhost`**.
