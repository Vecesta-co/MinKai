import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/shared', 'packages/workflows', 'packages/catalog', 'packages/providers', 'packages/fake-comfyui', 'packages/ui', 'apps/server', 'apps/web'],
  },
});
