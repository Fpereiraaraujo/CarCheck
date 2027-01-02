import type { FreezeFramePid } from '@carcheck/obd-core';

import { ENGINE_RUNNING_RPM } from '@/alerts/rules/live';
import { copy } from '@/copy/pt-BR';
import { formatNumber, formatThousands } from '@/design-system/format';

export type FrameValues = Partial<Record<FreezeFramePid, number>>;
export type MomentStepId = 'speed' | 'engine' | 'temperature' | 'fault';

export interface MomentStep {
  id: MomentStepId;
  title: string;
  detail: string;
}

const m = copy.moment;
/** Referências só para a frase ("ainda frio", "já quente"); não julgam a leitura. */
export const COLD_BELOW_C = 60;
export const WARM_FROM_C = 80;

const rpmText = (rpm: number) => m.rpm(formatThousands(Math.round(rpm)));

export function warmth(celsius: number): string {
  if (celsius < COLD_BELOW_C) return m.cold;
  return celsius < WARM_FROM_C ? m.warming : m.warm;
}

/** Cenas na ordem em que a pessoa entende. O que a central não guardou não vira cena. */
export function momentSteps(dtc: string, values: FrameValues, region: string | null): MomentStep[] {
  const { VEHICLE_SPEED: speed, ENGINE_RPM: rpm, COOLANT_TEMP: temp, ENGINE_LOAD: load } = values;
  const steps: MomentStep[] = [];
  if (speed !== undefined)
    steps.push({
      id: 'speed',
      title: speed < 1 ? m.stopped : m.speed(formatNumber(speed, 'km/h')),
      detail: m.speedLabel,
    });
  if (rpm !== undefined)
    steps.push({
      id: 'engine',
      title: rpm < ENGINE_RUNNING_RPM ? m.engineOff : rpmText(rpm),
      detail:
        load !== undefined && rpm >= ENGINE_RUNNING_RPM
          ? m.load(formatNumber(load, 'percent'))
          : m.engineLabel,
    });
  if (temp !== undefined)
    steps.push({
      id: 'temperature',
      title: `${formatNumber(temp, 'celsius')} °C`,
      detail: m.temperature(warmth(temp)),
    });
  steps.push({
    id: 'fault',
    title: m.faultTitle(dtc),
    detail: region ? m.region(region) : m.noRegion,
  });
  return steps;
}

/** Tudo numa frase, só com o que veio. Sem velocidade, giro nem temperatura não há frase. */
export function momentSentence(values: FrameValues): string | null {
  const { VEHICLE_SPEED: speed, ENGINE_RPM: rpm, COOLANT_TEMP: temp } = values;
  const parts = [
    speed === undefined ? null : speed < 1 ? m.sStopped : m.sSpeed(formatNumber(speed, 'km/h')),
    rpm === undefined ? null : rpm < ENGINE_RUNNING_RPM ? m.sEngineOff : m.sRpm(rpmText(rpm)),
    temp === undefined
      ? null
      : m.sTemp(
          warmth(temp),
          formatNumber(temp, 'celsius'),
          rpm !== undefined && rpm >= ENGINE_RUNNING_RPM,
        ),
  ].filter((p): p is string => p !== null);
  if (!parts.length) return null;
  const last = parts.pop() as string;
  return m.sentence(parts.length ? `${parts.join(', ')} e ${last}` : last);
}
