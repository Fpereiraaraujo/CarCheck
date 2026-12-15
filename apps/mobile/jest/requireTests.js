/**
 * Reporter que reprova a execução quando nenhum teste rodou.
 *
 * Parecer M2–M4 (P2): num worktree com caminho diferente o Jest chegou a terminar "verde"
 * sem achar teste. `passWithNoTests: false` cobre o caso "nenhum arquivo"; este reporter
 * cobre também o caso de arquivos encontrados com zero testes executados.
 * O Jest trata o erro devolvido por getLastError() como falha (código de saída 1).
 */
class RequireTestsReporter {
  constructor() {
    this.error = undefined;
  }

  onRunComplete(_contexts, results) {
    if (results.numPassedTests + results.numFailedTests === 0) {
      this.error = new Error('Nenhum teste executado: confira testMatch/roots do jest.config.js.');
      process.stderr.write(`\n${this.error.message}\n`);
    }
  }

  getLastError() {
    return this.error;
  }
}

module.exports = RequireTestsReporter;
