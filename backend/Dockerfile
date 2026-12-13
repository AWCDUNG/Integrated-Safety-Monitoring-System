FROM node:26-bookworm-slim

LABEL org.opencontainers.image.source="https://github.com/AWCDUNG/Integrated-Safety-Monitoring-System"
LABEL org.opencontainers.image.description="Integrated Safety Monitoring System — Node.js 24 Backend & Socket.IO"

ENV NODE_ENV=production

WORKDIR /app

# Copy package trước để tận dụng Docker layer cache
COPY package*.json ./

# Cài đúng theo lockfile cho môi trường production
RUN npm ci --omit=dev && npm cache clean --force

# Copy mã nguồn và cấp quyền thư mục uploads cho non-root user
COPY --chown=node:node . .
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads

# Chạy tiến trình dưới quyền non-root an toàn
USER node

EXPOSE 3000

HEALTHCHECK --interval=20s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
