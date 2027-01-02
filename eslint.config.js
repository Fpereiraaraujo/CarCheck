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
      '**/.next/**',
      '**/next-env.d.ts',
      'apps/mobile/android/**',
      'apps/mobile/ios/**',
      'apps/mobile/expo-env.d.ts',
      'apps/mobile/src/features/xray/xrayHtml.generated.ts',
    ],
  },
  expoConfig,
  {
    files: [
      'packages/obd-core/**/*.ts',
      'packages/obd-sim/**/*.ts',
      'packages/car-history/**/*.ts',
    ],
    rules: {
      // ADRs 0003 e 0034: núcleo, simulador e histórico não podem depender de React, React Native ou Expo.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(react|react-native|expo)($|[/-])',
              message: 'Pacote em TypeScript puro: não importe React, React Native ou Expo.',
            },
            {
              regex: '^@expo/',
              message: 'Pacote em TypeScript puro: não importe pacotes do Expo.',
            },
          ],
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['apps/mobile/src/**/*.{ts,tsx}'],
    ignores: [
      'apps/mobile/src/obd/createObdService.ts',
      'apps/mobile/src/obd/ble/bleManagerDriver.ts',
    ],
    rules: {
      // ADR 0007: só a raiz de composição carrega o simulador (e só em desenvolvimento).
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: 'obd-core/',
              message:
                'Importe só de @carcheck/obd-core: os arquivos internos criam comandos protegidos (ADR 0026).',
            },
            {
              regex: '^@carcheck/obd-sim($|/)',
              message:
                'O simulador só pode ser carregado por src/obd/createObdService.ts (ADR 0007).',
            },
            {
              regex: '^react-native-ble-manager($|/)',
              message: 'A biblioteca BLE só é usada em src/obd/ble/bleManagerDriver.ts.',
            },
          ],
        },
      ],
    },
  },
]);
