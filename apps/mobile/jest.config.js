/** @type {import('jest').Config} */
module.exports = {
  // Os testes rodam como no Android, a versão publicada; os do iPhone trocam o Platform.
  preset: 'jest-expo/android',
  // PC do Fernando ocupado com build estourava os 5 s padrão em testes de tela.
  testTimeout: 30000,
  setupFiles: ['<rootDir>/jest.setup.js'],
  // Padrão relativo (sem <rootDir>): no Windows o caminho absoluto com "\" e espaços quebrava
  // o glob. `roots` limita a busca à pasta de testes em qualquer lugar onde o clone estiver.
  roots: ['<rootDir>/__tests__'],
  testMatch: ['**/*.test.ts?(x)'],
  // Zero testes é falha, nunca sucesso (parecer M2–M4, P2).
  passWithNoTests: false,
  reporters: ['default', '<rootDir>/jest/requireTests.js'],
};
