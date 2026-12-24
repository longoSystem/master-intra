import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // A suíte cresceu (Wave 05); sob coleta paralela, o boot do app em beforeAll pode passar de 10 s.
    hookTimeout: 60000,
    testTimeout: 30000,
  },
});
