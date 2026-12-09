import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { argusDevBridgePlugin } from './vite-argus-bridge';

export default defineConfig({
  plugins: [react(), argusDevBridgePlugin()],
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/argus/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/argus/setup.ts'],
  },
});
