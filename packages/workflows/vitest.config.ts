import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'workflows',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: '../../coverage/workflows',
      thresholds: { lines: 85 },
    },
  },
});
