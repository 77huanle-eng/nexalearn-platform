import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  plugins: [react()],
  // Ép Vite gom sẵn các thư viện nặng vào cache để không phải quét lại mỗi lần mở
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      '@tanstack/react-query',
      'zustand',
      'axios',
      'lucide-react',
      'recharts',
      'three',
      'canvas-confetti'
    ],
  },
  server: {
    port: 5173,
    host: true,
    watch: {
      // Cấm Vite quét nhầm các thư mục không liên quan
      ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**'],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      },
      '/ws': {
        target: 'ws://127.0.0.1:8000',
        ws: true,
        changeOrigin: true,
      },
      '/static': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Tách riêng thư viện 3D và Biểu đồ để không làm nặng file JS chính
        manualChunks: {
          vendor_three: ['three'],
          vendor_charts: ['recharts'],
          vendor_icons: ['lucide-react'],
        },
      },
    },
  },
});
