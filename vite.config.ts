import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    // Listen on all interfaces so devcontainer port forwarding (IPv4) can reach it;
    // Vite's default binds only to localhost, which resolves to [::1] here.
    host: true,
    port: 5173,
    strictPort: true,
  },
  build: {
    // three.js alone is ~530 kB minified; don't warn about it.
    chunkSizeWarningLimit: 800,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
