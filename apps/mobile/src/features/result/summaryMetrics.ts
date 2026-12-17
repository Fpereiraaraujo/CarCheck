import type { DiagnosticResult } from '@carcheck/obd-core';

import type { LightsAnswer } from '@/dashboard/dashboardLights';

import { copy } from '@/copy/pt-BR';
import { formatReading } from '@/design-system/format';
import type { IconName, StatusTone } from '@/design-system/tokens';

import { readinessView } from './readinessView';

export interface SummaryMetric {
  key: 'codes' | 'mil' | 'readiness' | 'battery';
  icon: IconName;
  label: string;
  value: string;
  tone: StatusTone;
}

/**
 * Os quatro números do resumo (Início e resultado). Só o que foi lido: o que não respondeu
 * aparece como "não lido" ou "não informado", nunca como zero ou como "nenhum".
 */
export function summaryMetrics(result: DiagnosticResult): SummaryMetric[] {
  const { assessment, dtcs, mil } = result;
  const codesRead = assessment.severity !== 'UNKNOWN';
  const codes: SummaryMetric = {
    key: 'codes',
    icon: dtcs.length > 0 ? 'warning-outline' : 'checkmark-circle-outline',
    label: copy.summary.codes,
    value:
      dtcs.length > 0
        ? String(dtcs.length)
        : codesRead && assessment.completeness === 'COMPLETE'
          ? copy.summary.codesNone
          : copy.summary.codesUnread,
    tone:
      dtcs.length > 0
        ? 'attention'
        : codesRead && assessment.completeness === 'COMPLETE'
          ? 'ok'
          : 'neutral',
  };
  const milMetric: SummaryMetric = {
    key: 'mil',
    icon: 'bulb-outline',
    label: copy.summary.mil,
    value:
      mil.status !== 'OK'
        ? copy.summary.unknown
        : mil.value.on
          ? copy.result.milOn
          : copy.result.milOff,
    tone: mil.status !== 'OK' ? 'neutral' : mil.value.on ? 'attention' : 'ok',
  };
  const r = readinessView(result.readiness);
  const readiness: SummaryMetric = {
    key: 'readiness',
    icon: 'git-network-outline',
    label: copy.summary.readiness,
    value: r && r.total > 0 ? copy.summary.readinessValue(r.done, r.total) : copy.summary.unknown,
    tone: !r || r.total === 0 ? 'neutral' : r.incomplete === 0 ? 'ok' : 'info',
  };
  const battery = formatReading(result.batteryVoltage);
  const batteryMetric: SummaryMetric = {
    key: 'battery',
    icon: 'battery-charging-outline',
    label: copy.summary.battery,
    value: battery.available ? battery.text : copy.summary.unknown,
    tone: 'neutral',
  };
  return [codes, milMetric, readiness, batteryMetric];
}

export interface SystemRow {
  title: string;
  status: string;
  tone: StatusTone;
}

/**
 * "Status dos sistemas" do resultado. O motor mostra o que foi lido; os módulos que o app não
 * consulta aparecem um por um como "não consultado", para ninguém achar que foram verificados.
 */
export function systemRows(
  result: DiagnosticResult,
  lights: LightsAnswer | null = null,
): SystemRow[] {
  const [codes, mil, readiness] = summaryMetrics(result) as [
    SummaryMetric,
    SummaryMetric,
    SummaryMetric,
  ];
  const n = result.dtcs.length;
  const engineStatus =
    n > 0
      ? copy.summary.engineCodes(n)
      : codes.tone === 'ok'
        ? copy.summary.engineNone
        : copy.summary.codesUnread;
  return [
    { title: copy.summary.engine, status: engineStatus, tone: codes.tone },
    { title: copy.summary.mil, status: mil.value, tone: mil.tone },
    { title: copy.readiness.title, status: readiness.value, tone: readiness.tone },
    ...result.systemsNotQueried.map((s): SystemRow => {
      // O scanner não lê airbag nem ABS, mas a pessoa pode ter marcado a luz acesa no painel.
      const lit =
        (s.system === 'AIRBAG' && lights?.lights.includes('AIRBAG')) ||
        (s.system === 'ABS' && lights?.lights.includes('ABS'));
      return lit
        ? {
            title: copy.systems[s.system],
            status: copy.dashboard.systemLit,
            tone: s.system === 'AIRBAG' ? 'serious' : 'attention',
          }
        : { title: copy.systems[s.system], status: copy.summary.notQueried, tone: 'neutral' };
    }),
  ];
}
