import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // The real @raycast/api only works inside Raycast, so tests use a stub.
      '@raycast/api': fileURLToPath(new URL('./tests/mocks/raycast-api.ts', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
