import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Spawned CLI tests read dependency manifests from OneDrive; parallel workers can transiently lock them on Windows.
    maxWorkers: 1,
    projects: [
      'packages/shared',
      'packages/workflows',
      'packages/catalog',
      'packages/providers',
      'packages/fake-comfyui',
      'packages/ui',
      'apps/server',
      'apps/web',
    ],
  },
});
