import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'catalog',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: '../../coverage/catalog',
      thresholds: { lines: 85 },
    },
  },
});
