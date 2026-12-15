// Guarda do parecer M2–M4 (P2): execução com zero testes precisa reprovar.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RequireTestsReporter = require('../../jest/requireTests.js') as new () => {
  onRunComplete: (
    contexts: unknown,
    results: { numPassedTests: number; numFailedTests: number },
  ) => void;
  getLastError: () => Error | undefined;
};

describe('reporter que exige testes', () => {
  const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  afterAll(() => stderr.mockRestore());

  it('zero testes executados: devolve erro (Jest sai com código 1)', () => {
    const reporter = new RequireTestsReporter();
    reporter.onRunComplete(new Set(), { numPassedTests: 0, numFailedTests: 0 });
    expect(reporter.getLastError()).toBeInstanceOf(Error);
  });

  it('com testes executados: sem erro', () => {
    const reporter = new RequireTestsReporter();
    reporter.onRunComplete(new Set(), { numPassedTests: 3, numFailedTests: 0 });
    expect(reporter.getLastError()).toBeUndefined();
  });
});
