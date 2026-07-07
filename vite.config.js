import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 9278,
    strictPort: true,
    allowedHosts: ['134.119.214.215', 'localhost', 'voice.9278.io', '.9278.io'],
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 9278,
    strictPort: true,
    allowedHosts: ['134.119.214.215', 'localhost', 'voice.9278.io', '.9278.io'],
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
