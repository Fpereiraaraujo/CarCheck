import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text-summary', 'text'],
      // Critério de aceite do M2: ≥ 90% de linhas em policy/, elm327/ e decoder/.
      thresholds: {
        'src/policy/**': { lines: 90 },
        'src/elm327/**': { lines: 90 },
        'src/decoder/**': { lines: 90 },
      },
    },
  },
});
