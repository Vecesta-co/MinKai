import { defineConfig } from 'vitest/config';

// Opt-in live suite: hits real provider APIs and is gated per-suite on env keys.
// Kept separate from vitest.config.ts so `pnpm check` never touches the network.
export default defineConfig({
  test: {
    name: 'providers-live',
    environment: 'node',
    include: ['test/live/**/*.live.ts'],
    testTimeout: 190_000,
    hookTimeout: 30_000,
  },
});
