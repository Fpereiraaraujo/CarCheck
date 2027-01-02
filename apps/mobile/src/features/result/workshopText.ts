import { systemsForDtc } from '@carcheck/car-xray';
import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { formatDateTime } from '@/design-system/format';

/**
 * Pedido pronto para a oficina: os códigos, quando foram lidos e os testes a pedir antes de trocar
 * peça. Sem código, não há o que dizer (null). Dado simulado sai marcado.
 */
export function workshopText(
  result: DiagnosticResult,
  codes: readonly string[] = result.dtcs.map((x) => x.code),
): string | null {
  if (codes.length === 0) return null;
  const systems = [...new Set(codes.flatMap((code) => systemsForDtc(code).slice(0, 1)))];
  const checks = systems.map((s) => copy.xray.checks[s]).join(' ');
  const text = copy.xray.ask
    .mechanicCode(codes.join(', '), formatDateTime(result.finishedAt), checks)
    .replace(/ ”$/, '”');
  return result.origin === 'REAL' ? text : `${copy.share.simulated} ${text}`;
}
