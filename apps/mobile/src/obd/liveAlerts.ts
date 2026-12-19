import type { LiveRequest, LiveSnapshot } from '@carcheck/obd-core';

import type { AlertRules } from './alertRules';

/**
 * Alertas do Ao vivo, só com leituras OK desta rodada (valor velho ou ausente nunca dispara).
 * 112 °C é referência genérica (decisão do Fernando em 19/12): o antigo 105 °C virou só o limite
 * que o usuário escolhe por carro. Abaixo deles não quer dizer "tudo bem". A central de alertas
 * (`alerts/`) confirma com várias leituras antes de avisar e vibrar; aqui é só o aviso na tela.
 */
export const COOLANT_OVERHEAT_C = 112;
/** Com o motor funcionando, abaixo disto o alternador provavelmente não está carregando. */
export const CHARGING_LOW_V = 12.8;
export const ENGINE_RUNNING_RPM = 500;

export type BuiltInAlertId = 'OVERHEAT' | 'NOT_CHARGING';

export type LiveAlert =
  | { kind: BuiltInAlertId; id: BuiltInAlertId; tone: 'serious' | 'attention'; value: number }
  | {
      kind: 'ABOVE' | 'BELOW';
      /** `${sensor}:ABOVE`, estável para a vibração não repetir a cada rodada. */
      id: string;
      sensor: LiveRequest;
      limit: number;
      tone: 'attention';
      value: number;
    };

function ok(snapshot: LiveSnapshot, key: keyof LiveSnapshot['readings']): number | null {
  const r = snapshot.readings[key];
  return r?.status === 'OK' ? r.value : null;
}

/**
 * Alertas fixos (temperatura, carga) e os limites que o usuário escolheu por sensor.
 * Só leituras OK desta rodada disparam; sensor sem resposta não vira alerta nem "tudo certo".
 */
export function liveAlerts(snapshot: LiveSnapshot | null, rules: AlertRules = {}): LiveAlert[] {
  if (!snapshot) return [];
  const out: LiveAlert[] = [];
  const temp = ok(snapshot, 'COOLANT_TEMP');
  if (temp !== null && temp >= COOLANT_OVERHEAT_C)
    out.push({ kind: 'OVERHEAT', id: 'OVERHEAT', tone: 'serious', value: temp });
  const volts = ok(snapshot, 'CONTROL_MODULE_VOLTAGE');
  const rpm = ok(snapshot, 'ENGINE_RPM');
  if (volts !== null && rpm !== null && rpm >= ENGINE_RUNNING_RPM && volts < CHARGING_LOW_V)
    out.push({ kind: 'NOT_CHARGING', id: 'NOT_CHARGING', tone: 'attention', value: volts });
  for (const [sensor, rule] of Object.entries(rules) as [LiveRequest, AlertRules[LiveRequest]][]) {
    if (!rule) continue;
    const value = ok(snapshot, sensor);
    if (value === null) continue;
    if (rule.above !== undefined && value > rule.above)
      out.push({
        kind: 'ABOVE',
        id: `${sensor}:ABOVE`,
        sensor,
        limit: rule.above,
        tone: 'attention',
        value,
      });
    else if (rule.below !== undefined && value < rule.below)
      out.push({
        kind: 'BELOW',
        id: `${sensor}:BELOW`,
        sensor,
        limit: rule.below,
        tone: 'attention',
        value,
      });
  }
  return out;
}
