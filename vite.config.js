import { defineConfig } from 'vite';

// base './' để bản build chạy được ở mọi đường dẫn con (GitHub Pages, thư mục tĩnh...)
export default defineConfig({
  base: './',
  server: { port: 5173, host: '127.0.0.1' },
  preview: { port: 4173, host: '127.0.0.1' },
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
