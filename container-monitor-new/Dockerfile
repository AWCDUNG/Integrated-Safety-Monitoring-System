# ==========================================
# Stage 1: Build giao diện React + Vite 8 (Reproducible Multi-Stage Build)
# Dùng bookworm-slim (glibc) để tương thích tuyệt đối với native bundler Rolldown/Vite 8
# ==========================================
FROM node:20-bookworm-slim AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Mặc định để trống để app tự động gọi đường dẫn tương đối (/api & /) qua NGINX Reverse Proxy
ARG VITE_API_URL=""
ARG VITE_SOCKET_URL=""
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}

RUN npm run build

# ==========================================
# Stage 2: Phục vụ SPA tĩnh & Reverse Proxy qua NGINX
# ==========================================
FROM nginx:alpine

RUN rm -f /etc/nginx/conf.d/default.conf

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80 443

HEALTHCHECK --interval=20s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:80/nginx-health || exit 1

CMD ["nginx", "-g", "daemon off;"]
