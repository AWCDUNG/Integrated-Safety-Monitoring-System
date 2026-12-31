<div align="center">

# Integrated Safety Monitoring System
### End-to-End IoT Hardware, Real-Time Fleet Platform & Production Cloud Pipeline for Hazardous Container Transport

[![CI/CD Quality, Docker & Smoke Test](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/ci.yml/badge.svg)](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/ci.yml)
[![CD — Publish GHCR & Auto-Deploy VPS](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/cd.yml/badge.svg)](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/cd.yml)
[![Backup — Daily MongoDB to AWS S3](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/backup-s3.yml/badge.svg)](https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System/actions/workflows/backup-s3.yml)
![Award](https://img.shields.io/badge/Second%20Prize-Eproject%20Innovation%20Showcase%202025%20(ASU)-f59e0b?style=flat)

[![Live Demo](https://img.shields.io/badge/Live%20Production-project--container.duckdns.org-2563eb?style=for-the-badge&logo=amazonaws&logoColor=white)](https://project-container.duckdns.org)
[![API Docs](https://img.shields.io/badge/OpenAPI%203.1-Interactive%20Docs-10b981?style=for-the-badge&logo=openapiinitiative&logoColor=white)](https://project-container.duckdns.org/api/docs)
[![Health](https://img.shields.io/badge/API%20Health-Live%20Check-0f172a?style=for-the-badge)](https://project-container.duckdns.org/api/health)

</div>

> **Evolved from a Second Prize prototype at Eproject Innovation Showcase 2025 (Arizona State University)** into a **production-deployed Graduation Thesis platform** running 24/7 on **AWS EC2** behind **NGINX TLS 1.3**, backed by **MongoDB Atlas**, **Redis**, automated **GitHub Actions CI/CD**, and daily encrypted **AWS S3** backups.

---

## Try It Live in 3 Seconds

1. Open **[https://project-container.duckdns.org](https://project-container.duckdns.org)**.
2. Click the **1-Click Guest Mode** button on the login screen *(no registration or password required — instant read-only access to the live operations center)*.
3. Explore live fleet telemetry (**EEE01** hardware feed + simulated fleet vehicles **EEE02–EEE06**), interactive **ECharts** zoomable sensor graphs, **A → B Safe Route Planning** with road-hazard overlays, **`Ctrl + K` Command Palette**, and **Light / Obsidian Dark Mode**.
4. Inspect all 21 REST endpoints interactively at **[/api/docs](https://project-container.duckdns.org/api/docs)**.

---

## System Architecture & Tech Stack

<div align="center">
  <img src="./docs/architecture-tech-stack.jpg" alt="Container Monitor Tech Stack Architecture" width="760" />
</div>

### End-to-End Real-Time Data & Deployment Flow

```mermaid
flowchart LR
    ESP["ESP32 (C++ / FreeRTOS)\n7 Sensors: DHT11, MQ-2/7,\nMPU6050, Flame, LDR, GPS"]
    WEB["React 19 Web Console\n(Vite 8, Tailwind 4, ECharts 6, Leaflet)"]
    MOB["React Native Mobile App\n(Expo)"]
    NGINX["NGINX Reverse Proxy\nTLS 1.3 + HTTP/2 + Gzip\n(Let's Encrypt)"]
    API["Node.js 24 + Express 5\nREST API + Socket.IO\nZod v4 + JWT/RBAC"]
    REDIS[("Redis\n120s Cache · Lua Rate Limit\nSocket.IO Adapter")]
    MONGO[("MongoDB Atlas\nTelemetry · Alerts · Trips\nContainers · Chat")]
    S3[("AWS S3\nDaily AES-256 Gzip\nNDJSON Backups")]

    ESP -- "HTTPS POST + X-API-Key" --> NGINX
    WEB <-- "HTTPS REST & WSS" --> NGINX
    MOB <-- "HTTPS REST & WSS" --> NGINX
    NGINX --> API
    API <--> REDIS
    API <--> MONGO
    MONGO -. "GitHub Actions Cron\nSigV4 + AES-256" .-> S3
```

---

## Engineering Highlights & Verified Metrics

| Engineering Area | Implementation | Verified Result |
|---|---|---|
| **Bandwidth Optimization** | Query-level field projections (`fields=gps\|env\|gas\|motion\|security`) & compound MongoDB indexes | **-65% GPS payload size** (`54.3 KB → 19.1 KB`), **-45% latency** (`431 ms → 230 ms`) measured live on AWS EC2 |
| **Automated Quality Gate** | GitHub Actions 5-stage CI: secret scan, `npm audit`, ESLint, `node:test`, Vitest, Vite build & live Docker TLS smoke tests | **71 automated tests passing** (`41` Backend + `30` Frontend), **0 ESLint warnings**, **0 high CVEs** |
| **Real-Time & Scale** | Single global Socket.IO ingestion into Zustand store + TanStack Query route prefetching + Redis Adapter | Instant tab transitions, zero redundant polling, multi-instance Socket.IO presence sync |
| **Security Architecture** | Constant-time `X-API-Key` hardware auth, JWT HS256 with `tokenVersion` revocation, 3-tier RBAC (`Admin / Driver / Guest`), 8-digit Email OTP, magic-byte upload validation, atomic Redis Lua rate limiting | Fail-closed auth guards (`401`/`403` verified in CI & Production), private authenticated chat file serving |
| **Zero-Downtime CD & Backup** | Multi-stage Docker images published to GHCR with immutable `sha-<commit>` tags, auto-deployed to AWS EC2 + daily AWS S3 backup workflow | **~15s rollback** via `IMAGE_TAG=sha-<commit>`, daily **AES-256 Gzip** backups preserving BSON `$oid`/`$date` |

---

## Core Platform Capabilities

- **IoT Edge Firmware (`test_project/`)** — Dual-core ESP32 (C++ / FreeRTOS) reading 7 sensor channels (**DHT11** temperature/humidity & dew point, **MQ-2** LPG gas, **MQ-7** CO toxic gas, **MPU6050** roll/pitch/tilt/shock/vibration, **Flame IR**, **LDR** container door light-leak, **NEO-6M GPS**) and streaming securely over HTTPS TLS.
- **Fleet Operations Center (`container-monitor-new/`)** — Full-screen Leaflet fleet map, real-time sensor dashboards (**Environment, Gas, Security, Motion, GPS**), interactive **Apache ECharts 6** Canvas charts with DataZoom, sortable/paginated **TanStack Table v9** data grids, **`Ctrl + K`** Vietnamese diacritic-insensitive Command Palette, and Light/Dark themes.
- **Safe-Route Planning (A → B) & Road Hazards** — Compares shortest vs. safest routes via OSRM, detects congestion/sharp turns/roundabouts, and overlays crowdsourced road-hazard markers reported by drivers & dispatchers.
- **Operations Management & Communication** — End-to-end management for **Containers**, **Drivers** (license & hazmat expiry tracking), **Trip Schedules**, **Maintenance & Sensor Calibration**, **BI Reports** (ECharts stacked bar/line + CSV/PDF export), and **Real-Time 1-on-1 Chat** with validated attachments.
- **Mobile Companion (`container-monitor-mobile/`)** — Cross-platform **React Native (Expo)** app enabling drivers and supervisors to monitor cargo safety and live GPS on the go.

---

## Tech Stack Overview

| Layer | Technologies |
|---|---|
| **Embedded / IoT Edge** | ESP32, C/C++, FreeRTOS, DHT11, MQ-2, MQ-7, MPU6050, Flame IR, LDR, NEO-6M GPS, HTTPS TLS |
| **Backend & Real-Time** | Node.js 24, Express 5, Socket.IO 4.8 (+ Redis Adapter), Mongoose 9, Zod v4, OpenAPI 3.1 (Scalar), JWT, Nodemailer, Pino, Prometheus |
| **Database & Cache** | MongoDB Atlas (Compound Indexes), Redis (120s Cache, Atomic Lua Rate Limiter, OTP Store) |
| **Web & Mobile Clients** | React 19, Vite 8, Tailwind CSS 4, TanStack (Query v5, Router, Table v9), Zustand v5, Apache ECharts 6, Leaflet, React Native (Expo) |
| **DevOps, Cloud & QA** | Docker (Multi-stage), NGINX (TLS 1.3 / HTTP/2), Let's Encrypt, GitHub Actions CI/CD, GHCR, AWS EC2, AWS S3 (SigV4 + AES-256), `node:test`, Vitest, ESLint |

---

## Repository Structure

```text
Integrated-Safety-Monitoring-System/
├── backend/                     # Node.js 24 + Express 5 API, Socket.IO, Redis, MongoDB models, S3 backup & 41 tests
├── container-monitor-new/       # React 19 + Vite 8 Web Operations Center, NGINX TLS config & 30 Vitest tests
├── container-monitor-mobile/    # React Native (Expo) mobile companion app
├── test_project/                # ESP32 C++ firmware (stable baseline — 7 hardware sensors)
├── final/                       # ESP32 C++ firmware (optimized 4G Keep-Alive, priority alerts & adaptive interval)
├── docs/                        # System architecture infographic
├── .github/workflows/           # CI (ci.yml), GHCR + EC2 CD (cd.yml), Daily S3 Backup (backup-s3.yml)
├── docker-compose.yml           # Local full-stack development & CI smoke-test stack
└── docker-compose.prod.yml      # Production AWS EC2 deployment manifest (GHCR images + TLS certs)
```

---

## Quick Start

### 1. Run Full Stack Locally with Docker Compose (Recommended)

```bash
# 1. Clone repository and create backend environment file
git clone https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System.git
cd Integrated-Safety-Monitoring-System
cp backend/.env.example backend/.env

# 2. Launch NGINX + Web + Backend + Redis (using MongoDB Atlas URI in backend/.env)
docker compose up -d --build

# Or run completely offline with an embedded local MongoDB container:
docker compose --profile local-db up -d --build
```

Open **[http://localhost](http://localhost)** (or **https://localhost** with auto-generated fallback TLS certificates).

### 2. Run Automated Tests Locally

```bash
# Backend test suite (41 tests across 20 suites)
npm --prefix backend test

# Frontend lint, unit tests (30 Vitest tests) & production build
npm --prefix container-monitor-new run lint
npm --prefix container-monitor-new test
npm --prefix container-monitor-new run build
```

### 3. Production Rollback (AWS EC2)

Every passing deployment publishes immutable commit-tagged images (`ghcr.io/awcdung/integrated-safety-monitoring-system-{frontend,backend}:sha-<7>`). Rolling back on EC2 takes ~15 seconds without touching `.env`, SSL certificates, or database volumes:

```bash
cd /opt/container-monitor
IMAGE_TAG=sha-<previous-commit> docker compose -f docker-compose.prod.yml pull
IMAGE_TAG=sha-<previous-commit> docker compose -f docker-compose.prod.yml up -d
```

---

## Author

**Nguyen Van Dung** — B.Eng. in Electronics & Telecommunications, Phenikaa University
- **GitHub:** [github.com/AWCDUNG](https://github.com/AWCDUNG)
- **LinkedIn:** [linkedin.com/in/gpwcdung](https://www.linkedin.com/in/gpwcdung/)
- **Email:** 21013348@st.phenikaa-uni.edu.vn
