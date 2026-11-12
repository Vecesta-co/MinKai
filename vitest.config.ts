import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/shared', 'packages/catalog', 'packages/providers', 'packages/ui', 'apps/server', 'apps/web'],
  },
});
