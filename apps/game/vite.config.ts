import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  publicDir: path.resolve(__dirname, '../../assets'),
  resolve: {
    alias: {
      '@poe/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@poe/physics': path.resolve(__dirname, '../../packages/physics/src/index.ts'),
      '@poe/game-engine/quality': path.resolve(__dirname, '../../packages/game-engine/src/quality.ts'),
      '@poe/game-engine': path.resolve(__dirname, '../../packages/game-engine/src/index.ts'),
      '@poe/multiplayer': path.resolve(__dirname, '../../packages/multiplayer/src/index.ts'),
    },
  },
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d-compat'],
  },
  server: {
    port: 8080,
    host: true,
    proxy: {
      '/api': 'http://localhost:3001',
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1800,
  },
});
