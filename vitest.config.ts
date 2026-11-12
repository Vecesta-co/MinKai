import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/shared', 'packages/catalog', 'packages/ui', 'apps/server', 'apps/web'],
  },
});
