import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/shared', 'packages/workflows', 'packages/catalog', 'packages/providers', 'packages/ui', 'apps/server', 'apps/web'],
  },
});
