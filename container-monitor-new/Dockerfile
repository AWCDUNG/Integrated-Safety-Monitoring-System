# ==========================================
# Stage 1: Build giao diện React + Vite 8 & Tạo chứng chỉ TLS dự phòng
# ==========================================
FROM node:20-bookworm-slim AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL=""
ARG VITE_SOCKET_URL=""
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}

RUN npm run build && node scripts/genFallbackCert.mjs /app/fallback-certs

# ==========================================
# Stage 2: Phục vụ SPA tĩnh & SSL/TLS Termination qua NGINX (:80 & :443)
# ==========================================
FROM nginx:alpine

LABEL org.opencontainers.image.source="https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System"
LABEL org.opencontainers.image.description="Integrated Safety Monitoring System — React 19 SPA & NGINX TLS 1.3 Reverse Proxy"

RUN rm -f /etc/nginx/conf.d/default.conf && mkdir -p /etc/nginx/snippets /etc/nginx/certs /var/www/certbot

COPY nginx-routes.snippet.conf /etc/nginx/snippets/app-routes.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/fallback-certs /etc/nginx/fallback-certs
COPY 40-init-ssl.sh /docker-entrypoint.d/40-init-ssl.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-init-ssl.sh && chmod +x /docker-entrypoint.d/40-init-ssl.sh

COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80 443

HEALTHCHECK --interval=20s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:80/nginx-health || exit 1

CMD ["nginx", "-g", "daemon off;"]
