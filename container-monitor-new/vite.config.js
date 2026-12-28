import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    TanStackRouterVite({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('echarts') || id.includes('zrender')) return 'vendor-charts';
          if (id.includes('leaflet')) return 'vendor-map';
          if (id.includes('socket.io') || id.includes('engine.io') || id.includes('axios')) return 'vendor-net';
          if (id.includes('lucide-react') || id.includes('react-hot-toast')) return 'vendor-ui';
          if (
            id.includes('@tanstack') ||
            id.includes('zustand') ||
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/') ||
            id.includes('\\react\\') ||
            id.includes('\\react-dom\\') ||
            id.includes('\\scheduler\\')
          ) {
            return 'vendor-react';
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0', // Cho phép kết nối trực tiếp từ mạng WiFi LAN
    port: 5173,
  },
})
