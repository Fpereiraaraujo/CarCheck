/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // PC do Fernando ocupado com build estourava os 5 s padrão em testes de tela.
  testTimeout: 30000,
  setupFiles: ['<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/__tests__/**/*.test.ts?(x)'],
};
