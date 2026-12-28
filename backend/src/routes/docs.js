// File: src/routes/docs.js
// Cung cấp đặc tả OpenAPI 3.1 JSON (/api/openapi.json) và giao diện Scalar tương tác (/api/docs)
const express = require('express');
const { buildOpenApiSpec } = require('../docs/openapi');

const router = express.Router();

const SCALAR_HTML = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Container Monitoring — OpenAPI 3.1 Docs</title>
    <style>
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; }
    </style>
  </head>
  <body>
    <script
      id="api-reference"
      data-url="/api/openapi.json"
      data-configuration='{"theme":"kepler","layout":"modern","defaultHttpClient":{"targetKey":"js","clientKey":"fetch"}}'
    ></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
    <noscript>Vui lòng bật JavaScript hoặc xem đặc tả JSON tại <a href="/api/openapi.json">/api/openapi.json</a>.</noscript>
  </body>
</html>`;

router.get('/openapi.json', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildOpenApiSpec('/'));
});

router.get('/docs', (req, res) => {
  // Mở CSP riêng cho trang tài liệu Scalar để nạp bundle UI từ jsDelivr, giữ nguyên Helmet chặt cho toàn bộ API khác
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self' https://cdn.jsdelivr.net; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; font-src 'self' data: https://cdn.jsdelivr.net https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https: http:;"
  );
  res.type('html').send(SCALAR_HTML);
});

module.exports = router;
