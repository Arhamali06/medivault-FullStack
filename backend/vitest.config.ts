import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: 'tests/temporaryDatabase.ts',
    env: { TZ: 'Asia/Karachi' },
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
