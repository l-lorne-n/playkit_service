import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Test environment
    environment: 'node',

    // Enable global test APIs (describe, it, expect)
    globals: true,

    // Setup file
    setupFiles: ['./config/setup.ts'],

    // Test file patterns
    include: [
      '**/*.test.ts',
      '**/*.spec.ts'
    ],

    // Exclude
    exclude: ['node_modules'],

    // Timeout settings (AI calls need longer timeout)
    testTimeout: 120000,
    hookTimeout: 60000,

    // Run tests sequentially to avoid API rate limiting
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true
      }
    },

    // Reporter
    reporters: ['verbose']
  }
})
