import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import type { LightsAnswer } from '@/dashboard/dashboardLights';
import { buildShareText } from '../result/shareText';

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? '',
  );
}

/**
 * Reusa o relatório validado de texto, com origem e limitações. As luzes do painel que a pessoa
 * marcou entram também: airbag e ABS o scanner não lê, e o mecânico precisa saber.
 */
export function diagnosticDocument(result: DiagnosticResult, lights: LightsAnswer | null = null) {
  const text = `${copy.benchmark.origins[result.origin]}\n${buildShareText(result, lights)}`;
  return {
    text,
    html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>body{font:12pt sans-serif;color:#172033;margin:28pt}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45}</style></head><body><pre>${escapeHtml(text)}</pre></body></html>`,
  };
}
