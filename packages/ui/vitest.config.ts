import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'ui',
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    // Theme registry reads themes/*.css via ?raw; without this vitest stubs
    // CSS modules to empty strings.
    css: true,
  },
});
