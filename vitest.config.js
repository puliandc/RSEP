import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json', 'lcov'],
      all: true,
      include: [
        'js/**/*.js',
        '!js/libs/**',
        '!js/base/**'
      ],
      exclude: [
        'node_modules/**',
        'tests/**',
        'js/libs/**',
        'js/base/**'
      ],
      statements: 80,
      branches: 80,
      functions: 80,
      lines: 80,
    },
    include: [
      'tests/**/*.test.mjs',
      'tests/**/*.test.js'
    ],
    exclude: [
      'node_modules/**',
      'tests/fixtures/**',
      'tests/utils/**',
      'tests/mocks/**'
    ],
    root: '.',
  },
})
