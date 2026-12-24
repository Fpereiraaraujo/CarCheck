import type { DiagnosticResult } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { isCleanCheck } from '@/obd/cleanCheck';
import { sortBySeriousness, type LightsAnswer } from '@/dashboard/dashboardLights';
import { formatDateTime, formatReading } from '@/design-system/format';

import { assessmentBadges, assessmentSummary } from './assessmentView';
import { readinessView } from './readinessView';

const READINGS = [
  'COOLANT_TEMP',
  'ENGINE_RPM',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'CONTROL_MODULE_VOLTAGE',
] as const;

/**
 * Texto do resultado para mandar ao mecânico (WhatsApp, e-mail...). Só o que foi lido:
 * sem VIN, placa, localização ou nome. Dado simulado é avisado na primeira linha útil.
 */
export function buildShareText(
  result: DiagnosticResult,
  lights: LightsAnswer | null = null,
): string {
  const { assessment } = result;
  const lines: string[] = [copy.share.heading(formatDateTime(result.finishedAt))];
  if (result.origin !== 'REAL') lines.push(copy.share.simulated);
  lines.push('');
  lines.push(
    `${copy.share.assessment}: ${assessmentBadges(assessment)
      .map((b) => b.label)
      .join(' · ')}`,
  );
  lines.push(assessmentSummary(assessment));

  const mil = result.mil;
  lines.push(
    `${copy.share.mil}: ${
      mil.status === 'OK'
        ? mil.value.on
          ? copy.result.milOn
          : copy.result.milOff
        : copy.result.milUnknown
    }`,
  );

  if (lights) {
    lines.push(
      `${copy.share.panel}: ${
        lights.lights.length === 0
          ? copy.share.panelNone
          : sortBySeriousness(lights.lights)
              .map((l) => copy.dashboard.short[l])
              .join(', ')
      } ${copy.share.panelSource}`,
    );
  }

  lines.push('', `${copy.share.codes}:`);
  if (result.dtcs.length === 0)
    lines.push(isCleanCheck(result) ? copy.share.noCodes : copy.share.codesUnread);
  for (const dtc of result.dtcs) {
    const states = dtc.states.map((s) => copy.dtcStates[s].label.toLowerCase()).join(', ');
    const title = copy.fault.explain(dtc.code)?.title;
    lines.push(`- ${dtc.code} (${states})${title ? `: ${title}` : ''}`);
  }

  if (assessment.incomplete.length > 0) {
    lines.push('', `${copy.share.incomplete}:`);
    for (const { request, status } of assessment.incomplete) {
      lines.push(`- ${copy.faultQueries[request] ?? request}: ${copy.queryStatus[status]}`);
    }
  }

  const readiness = readinessView(result.readiness);
  if (readiness && readiness.total > 0) {
    lines.push(
      '',
      `${copy.share.readiness}: ${copy.readiness.summary(readiness.done, readiness.total)}`,
    );
    const pending = readiness.monitors.filter((m) => !m.complete);
    if (pending.length > 0)
      lines.push(
        `${copy.share.readinessIncomplete}: ${pending.map((m) => copy.readiness.monitors[m.id]).join(', ')}`,
      );
  }

  const readings = READINGS.flatMap((r) => {
    const reading = result.readings[r];
    const label = copy.result.readings[r];
    return reading && label ? [`- ${label}: ${formatReading(reading).text}`] : [];
  });
  readings.push(`- ${copy.result.batteryVoltage}: ${formatReading(result.batteryVoltage).text}`);
  lines.push('', `${copy.share.readings}:`, ...readings);

  lines.push('', copy.share.scope, copy.share.footer);
  return lines.join('\n');
}
