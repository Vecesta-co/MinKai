import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // OneDrive-backed node_modules can transiently lock files under high worker concurrency on Windows.
    maxWorkers: 4,
    projects: ['packages/shared', 'packages/workflows', 'packages/catalog', 'packages/providers', 'packages/fake-comfyui', 'packages/ui', 'apps/server', 'apps/web'],
  },
});
