import { defineConfig } from 'vitest/config';

// Config propia de QA: no toca la config raíz (`vitest.config.js`, dueño del pipeline).
// Corre con: npx.cmd vitest run --config e2e/vitest.config.ts
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['e2e/**/*.spec.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    reporters: ['default'],
  },
});
