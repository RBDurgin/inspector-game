import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    // three.js alone is ~530 kB minified; don't warn about it.
    chunkSizeWarningLimit: 800,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
