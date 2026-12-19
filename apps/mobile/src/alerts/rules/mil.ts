import type { MilStatus } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';

import type { AlertSettings } from '../settings';
import type { Observation } from '../types';

const m = copy.alerts.dtc.mil;

/** Duas leituras seguidas da luz acesa antes de avisar (resposta isolada não basta). */
export const MIL_NEED = { samples: 2, ms: 0 } as const;

/**
 * Luz de injeção (PID 0101) lida pelo monitoramento em segundo plano (ADR 0019). Abre quando a
 * luz acende, fecha como "não apareceu mais" quando apaga: isso não confirma reparo. Os códigos
 * em si continuam vindo da verificação, com o carro parado.
 */
export function milObservations(
  mil: MilStatus | null,
  carId: string,
  settings: AlertSettings,
): Observation[] {
  if (!mil || !settings.diagnostic) return [];
  return [
    {
      key: `dtc.mil:${carId}:engine`,
      ruleId: 'dtc.mil',
      category: 'diagnostic',
      carId,
      origin: mil.origin,
      at: mil.at,
      level: mil.on ? 1 : 0,
      need: MIL_NEED,
      close: { status: 'unconfirmed', note: m.gone },
      present: {
        title: m.title,
        body: m.body(mil.dtcCount),
        severity: 'warning',
        source: 'ecu',
        note: m.note,
        route: '/diagnostico',
      },
    },
  ];
}
