// Configuração única de lint do monorepo (ESLint 9, flat config).
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  {
    ignores: [
      '**/node_modules/**',
      '**/coverage/**',
      '**/.expo/**',
      '**/dist/**',
      'apps/mobile/android/**',
      'apps/mobile/ios/**',
      'apps/mobile/expo-env.d.ts',
    ],
  },
  expoConfig,
  {
    files: ['packages/obd-core/**/*.ts'],
    rules: {
      // ADR 0003: o núcleo OBD não pode depender de React, React Native ou Expo.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(react|react-native|expo)($|[/-])',
              message: 'obd-core é TypeScript puro: não importe React, React Native ou Expo.',
            },
            {
              regex: '^@expo/',
              message: 'obd-core é TypeScript puro: não importe pacotes do Expo.',
            },
          ],
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
]);
