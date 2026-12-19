/**
 * Laços longos de leitura (medir consumo, desempenho) avisam aqui que estão usando o scanner.
 * O diário de viagens, que roda sozinho, espera enquanto houver algum.
 */
const owners = new Set<string>();

export function claimScanner(owner: string): void {
  owners.add(owner);
}

export function releaseScanner(owner: string): void {
  owners.delete(owner);
}

export function scannerClaimed(except?: string): boolean {
  for (const o of owners) if (o !== except) return true;
  return false;
}

/** Só para testes. */
export function resetScannerClaimsForTests(): void {
  owners.clear();
}
