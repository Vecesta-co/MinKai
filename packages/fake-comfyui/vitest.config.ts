import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'fake-comfyui',
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
