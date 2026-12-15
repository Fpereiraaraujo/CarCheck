import type { AdapterProfile, Trace, TraceSummary, VehicleCapabilities } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';

const t = copy.scannerTest;

/** Leituras mostradas na tela, na ordem (as tabelas de suporte e os modos de falha ficam fora). */
export const TEST_READINGS = [
  'MONITOR_STATUS',
  'ENGINE_RPM',
  'COOLANT_TEMP',
  'VEHICLE_SPEED',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'CONTROL_MODULE_VOLTAGE',
  'DISTANCE_WITH_MIL',
  'DISTANCE_SINCE_CLEAR',
  'TIME_SINCE_CLEAR',
] as const;

/** Linhas do resumo da gravação, só com o que houver. */
export function summaryLines(s: TraceSummary): string[] {
  const lines = [t.conversationStats(s.commands, s.ecuRequests)];
  if (s.firstEcuMs !== null) lines.push(t.firstReply(t.ms(s.firstEcuMs)));
  if (s.ecuMedianMs !== null && s.ecuMaxMs !== null)
    lines.push(t.typicalReply(t.ms(s.ecuMedianMs), t.ms(s.ecuMaxMs)));
  if (s.noData) lines.push(t.noDataCount(s.noData));
  if (s.errors) lines.push(t.errorCount(s.errors));
  if (s.unanswered) lines.push(t.unansweredCount(s.unanswered));
  return lines;
}

/**
 * Texto para compartilhar: resumo legível e, embaixo, a gravação completa em JSON (vira
 * teste de replay). Só dados técnicos: sem placa, chassi, localização ou endereço do scanner.
 */
export function buildConversationText(input: {
  trace: Trace;
  summary: TraceSummary;
  adapter: AdapterProfile | null;
  capabilities: VehicleCapabilities | null;
  appVersion: string;
  droppedSteps?: number;
}): string {
  const { trace, summary, adapter, capabilities } = input;
  const lines = [
    t.reportHeader,
    trace.note,
    t.reportApp(input.appVersion),
    t.reportOrigin(trace.origin ?? '?'),
    `${t.adapterTitle}: ${trace.device.name}`,
  ];
  if (adapter) {
    lines.push(`${t.reportedId}: ${adapter.reportedId ?? t.unknown}`);
    lines.push(
      `${t.voltage}: ${adapter.voltage !== null ? t.voltageValue(adapter.voltage.toFixed(1).replace('.', ',')) : t.unknown}`,
    );
    lines.push(`${t.headers}: ${adapter.headersEnabled ? t.yes : t.no}`);
  }
  if (capabilities) {
    lines.push(`${t.protocol}: ${capabilities.protocol ?? t.unknown}`);
    for (const id of TEST_READINGS)
      lines.push(
        `${t.requests[id]}: ${capabilities.supportedRequests.includes(id) ? t.supported : t.notSupported}`,
      );
  }
  lines.push(...summaryLines(summary));
  if (input.droppedSteps) lines.push(t.droppedSteps(input.droppedSteps));
  lines.push('', t.reportJson, JSON.stringify(trace));
  return lines.join('\n');
}
