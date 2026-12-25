import type { PartId } from '@carcheck/car-xray';
import type { DataOrigin, DiagnosticResult } from '@carcheck/obd-core';
import type { Href } from 'expo-router';

import { CHARGING_LOW_V, ENGINE_RUNNING_RPM } from '@/alerts/rules/live';
import type { Alert } from '@/alerts/types';
import type { BatteryMeasure, BatteryRecord } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import {
  SERIOUS_LIGHTS,
  sortBySeriousness,
  type DashboardLight,
  type LightsAnswer,
} from '@/dashboard/dashboardLights';
import { formatNumber, formatReading } from '@/design-system/format';
import type { StatusTone } from '@/design-system/tokens';
import type { ItemStatus, MaintenanceItemId } from '@/maintenance/maintenance';

import { coolingCard, voltageOf, type SystemCard } from '../result/DiagnosticOverview';
import { OLD_AFTER_MS, partsForAlert } from './model';

/**
 * Tudo o que o app encontrou de errado além dos códigos de falha (ADR 0030): teste de bateria,
 * alertas ativos, leituras fora do limite, luzes que a pessoa marcou e trocas vencidas. Regras sem
 * React, para o Raio-X, o Início e o Diagnóstico contarem a mesma história.
 */

/** critical: alerta crítico ativo. problem: medida reprovada ou luz vermelha. warning: atenção. */
export type FindingLevel = 'critical' | 'problem' | 'warning';

export type FindingTopic =
  | 'battery.resting'
  | 'battery.crank'
  | 'charging.low'
  | 'charging.high'
  | 'temperature'
  | 'mil'
  | `alert.${string}`
  | `light.${DashboardLight}`
  | `maintenance.${MaintenanceItemId}`;

export interface Finding {
  /** Um achado por assunto: a mesma falha vista por dois caminhos não aparece duas vezes. */
  topic: FindingTopic;
  level: FindingLevel;
  /** Peças a acender. Vazio: o desenho não tem a peça e a linha abre a tela de origem. */
  parts: readonly PartId[];
  title: string;
  body: string;
  /** O dado que sustenta o achado: medida e limite, ou quem informou. */
  evidence: string;
  at: number;
  causes: readonly string[];
  urgent: string;
  route: Href;
  action: string;
}

export const LEVEL_TONE = {
  critical: 'serious',
  problem: 'serious',
  warning: 'attention',
} as const satisfies Record<FindingLevel, StatusTone>;

const LEVELS: readonly FindingLevel[] = ['critical', 'problem', 'warning'];
const worse = (a: Finding, b: Finding) =>
  LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.at - a.at;

const f = copy.xray.findings;
const CHARGING_PARTS: readonly PartId[] = ['alternator', 'battery', 'belt'];
const HOT_PARTS = partsForAlert({ ruleId: 'temperature.high' });

const LIGHT_PARTS: Record<DashboardLight, readonly PartId[]> = {
  AIRBAG: ['airbag'],
  BRAKE: ['brakes'],
  OIL: ['oilPan'],
  TEMPERATURE: HOT_PARTS,
  // A pessoa viu o símbolo da bateria: é nela que o toque abre.
  BATTERY: ['battery', 'alternator', 'belt'],
  ENGINE: [],
  ABS: ['abs'],
  STEERING: [],
  TIRES: ['wheels'],
};

const SERVICE_PARTS: Record<MaintenanceItemId, readonly PartId[]> = {
  OIL: ['oilPan'],
  AIR_FILTER: ['airFilter'],
  CABIN_FILTER: [],
  SPARK_PLUGS: ['head'],
  BRAKE_FLUID: ['brakes'],
  COOLANT: ['reservoir', 'radiator'],
  TIMING_BELT: ['camshaft'],
  TIRE_ROTATION: ['wheels'],
  BATTERY: ['battery'],
};

/** O que se sabe do carro em uso hoje. Nunca entra numa verificação antiga nem de compra. */
export interface CurrentCar {
  carId: string | null;
  /** Id do carro na central de alertas ('demo' para dados simulados). */
  alertCar: string;
  origin: DataOrigin;
  alerts: readonly Alert[];
  /** Testes de bateria, do mais novo para o mais antigo. */
  tests: readonly BatteryRecord[];
  maintenance: readonly ItemStatus[];
}

export interface FindingsInput {
  result: DiagnosticResult | null;
  /** Luzes que a pessoa marcou nesta verificação. */
  lights: LightsAnswer | null;
  current: CurrentCar | null;
  now: number;
}

const JUDGED: ReadonlySet<StatusTone> = new Set(['ok', 'attention', 'serious']);
type Measured = 'resting' | 'crank' | 'charging';

/** Os testes que valem para este carro: mesma origem, até 30 dias, do mais novo para o antigo. */
export function carTests(
  { carId, origin, tests }: Pick<CurrentCar, 'carId' | 'origin' | 'tests'>,
  now: number,
): BatteryRecord[] {
  return tests.filter(
    (t) => t.carId === carId && t.origin === origin && now - t.at <= OLD_AFTER_MS,
  );
}

/** A medida mais nova que deu resultado. "Não medido" não apaga a anterior. */
function lastMeasure(tests: readonly BatteryRecord[], key: Measured) {
  const test = tests.find((t) => t[key].volts !== null && JUDGED.has(t[key].tone));
  return test ? { at: test.at, measure: test[key] } : null;
}

function batteryFindings(current: CurrentCar, now: number): { bad: Finding[]; okAt: OkAt } {
  const tests = carTests(current, now);
  const replacedAt = current.maintenance.find((i) => i.item === 'BATTERY')?.last?.at ?? 0;
  const bad: Finding[] = [];
  const okAt: OkAt = { resting: 0, charging: 0 };
  const add = (key: Measured, topic: FindingTopic, parts: readonly PartId[]) => {
    const last = lastMeasure(tests, key);
    if (!last) return;
    const { at, measure } = last;
    if (measure.tone === 'ok') {
      if (key !== 'crank') okAt[key] = at;
      return;
    }
    // Bateria trocada depois do teste: a medida era da antiga.
    if (key !== 'charging' && replacedAt > at) return;
    bad.push(batteryFinding(topic, parts, measure, copy.battery.rows[key], at));
  };
  add('resting', 'battery.resting', ['battery']);
  add('crank', 'battery.crank', ['battery', 'starter']);
  const charging = lastMeasure(tests, 'charging')?.measure.verdict;
  add('charging', charging === 'CHARGING_HIGH' ? 'charging.high' : 'charging.low', CHARGING_PARTS);
  return { bad, okAt };
}

interface OkAt {
  resting: number;
  charging: number;
}

type ElectricalTopic = 'battery.resting' | 'battery.crank' | 'charging.low' | 'charging.high';
const electrical = (topic: ElectricalTopic) => {
  const { causes, urgent, title } = f.electrical[topic];
  return { causes, urgent, title };
};

function batteryFinding(
  topic: FindingTopic,
  parts: readonly PartId[],
  measure: BatteryMeasure,
  row: string,
  at: number,
): Finding {
  return {
    topic,
    level: measure.tone === 'serious' ? 'problem' : 'warning',
    parts,
    ...electrical(topic as ElectricalTopic),
    body: copy.battery.verdicts[measure.verdict],
    evidence: f.batteryEvidence(row, copy.battery.volts(measure.volts ?? 0)),
    at,
    route: '/bateria',
    action: f.actions.battery,
  };
}

/** Leituras da própria verificação que ficaram fora da referência que o app já usa. */
function checkFindings(result: DiagnosticResult): Finding[] {
  const out: Finding[] = [];
  const at = result.finishedAt;
  const base = { at, route: '/resultado', action: f.actions.check } as const;
  const coolant = result.readings.COOLANT_TEMP;
  if (coolant && coolingCard(coolant).tone === 'attention')
    out.push({
      ...base,
      topic: 'temperature',
      level: 'problem',
      parts: HOT_PARTS,
      title: f.temperature.title,
      body: f.temperature.body,
      evidence: f.readingEvidence(copy.result.overview.cooling, formatReading(coolant).text),
      causes: f.temperature.causes,
      urgent: f.temperature.urgent,
    });
  const reading = voltageOf(result);
  const volts = reading?.status === 'OK' ? reading.value : null;
  if (volts !== null) {
    const rpm = result.readings.ENGINE_RPM;
    const running = rpm?.status === 'OK' && rpm.value >= ENGINE_RUNNING_RPM;
    const topic: ElectricalTopic | null =
      volts > 15
        ? 'charging.high'
        : running && volts < CHARGING_LOW_V
          ? 'charging.low'
          : volts < 12
            ? 'battery.resting'
            : null;
    if (topic)
      out.push({
        ...base,
        topic,
        level: 'warning',
        parts: topic === 'battery.resting' ? ['battery'] : CHARGING_PARTS,
        ...electrical(topic),
        body: f.electrical[topic].body,
        evidence: f.readingEvidence(
          copy.result.overview.battery,
          `${formatNumber(volts, 'volt')} V`,
        ),
      });
  }
  if (result.assessment.milOnWithoutCodes)
    out.push({
      ...base,
      topic: 'mil',
      level: 'warning',
      parts: [],
      title: f.mil.title,
      body: f.mil.body,
      evidence: f.mil.evidence,
      causes: [],
      urgent: copy.xray.ask.urgentCode,
    });
  return out;
}

function lightFindings(result: DiagnosticResult, answer: LightsAnswer): Finding[] {
  return (
    sortBySeriousness(answer.lights)
      // Com código ou com a luz já lida pela central, a linha do código conta a mesma história.
      .filter(
        (l) => l !== 'ENGINE' || (!result.dtcs.length && !result.assessment.milOnWithoutCodes),
      )
      .map((light) => ({
        topic: `light.${light}` as const,
        level: SERIOUS_LIGHTS.has(light) ? 'problem' : 'warning',
        parts: LIGHT_PARTS[light],
        ...copy.dashboard.alerts[light],
        evidence: copy.dashboard.informedByYou,
        at: answer.at,
        causes: [],
        urgent: copy.dashboard.alerts[light].body,
        route: '/resultado',
        action: f.actions.check,
      }))
  );
}

function alertFindings(
  { alerts, alertCar }: CurrentCar,
  codes: ReadonlySet<string>,
  now: number,
): Finding[] {
  return alerts
    .filter(
      (a) =>
        a.carId === alertCar &&
        a.status === 'active' &&
        a.archivedAt === undefined &&
        (a.severity === 'critical' ||
          // Tanque baixo é aviso, não defeito. Aviso comum antigo já não fala de hoje.
          (a.severity === 'warning' &&
            a.ruleId !== 'fuel.low' &&
            now - a.observedAt <= OLD_AFTER_MS)) &&
        !(a.code && codes.has(a.code)),
    )
    .flatMap((a) => {
      const parts = partsForAlert(a);
      if (!parts.length) return [];
      const topic: FindingTopic =
        a.ruleId === 'temperature.high'
          ? 'temperature'
          : a.ruleId === 'electrical.charging'
            ? a.key.endsWith(':over')
              ? 'charging.high'
              : 'charging.low'
            : `alert.${a.key}`;
      const known =
        topic === 'temperature'
          ? f.temperature
          : topic === 'charging.high' || topic === 'charging.low'
            ? f.electrical[topic]
            : null;
      return [
        {
          topic,
          level: a.severity === 'critical' ? ('critical' as const) : ('warning' as const),
          parts,
          title: a.title,
          body: a.body,
          evidence: f.alertEvidence,
          at: a.observedAt,
          causes: known?.causes ?? [],
          urgent:
            a.severity === 'critical'
              ? copy.xray.ask.urgentSerious
              : (known?.urgent ?? f.urgentWarning),
          route: { pathname: '/alertas/[id]', params: { id: a.id } } satisfies Href,
          action: f.actions.alert,
        },
      ];
    });
}

function serviceFindings(items: readonly ItemStatus[]): Finding[] {
  return items.flatMap((i) => {
    const parts = SERVICE_PARTS[i.item];
    if (i.status !== 'OVERDUE' || !i.last || !parts.length) return [];
    return [
      {
        topic: `maintenance.${i.item}` as const,
        level: 'warning' as const,
        parts,
        title: f.serviceTitle(copy.maintenance.items[i.item].name),
        body: f.serviceBody,
        evidence: i.custom ? f.serviceCustom : f.serviceGeneric,
        at: i.last.at,
        causes: [],
        urgent: f.serviceUrgent,
        route: '/manutencao' as const,
        action: f.actions.service,
      },
    ];
  });
}

/** Achados do mais grave para o menos grave, um por assunto. */
export function findingsFrom({ result, lights, current, now }: FindingsInput): Finding[] {
  const all: Finding[] = [];
  let okAt: OkAt = { resting: 0, charging: 0 };
  if (current) {
    const battery = batteryFindings(current, now);
    okAt = battery.okAt;
    all.push(
      ...battery.bad,
      ...alertFindings(current, new Set(result?.dtcs.map((d) => d.code)), now),
      ...(current.origin === 'REAL' ? serviceFindings(current.maintenance) : []),
    );
  }
  // No carro de hoje, leitura de mais de 30 dias já não diz como ele está.
  if (result && (!current || now - result.finishedAt <= OLD_AFTER_MS)) {
    const cleared = (x: Finding) =>
      (x.topic === 'battery.resting' && okAt.resting > x.at) ||
      (x.topic.startsWith('charging.') && okAt.charging > x.at);
    all.push(...checkFindings(result).filter((x) => !cleared(x)));
    if (lights) all.push(...lightFindings(result, lights));
  }
  const seen = new Set<FindingTopic>();
  return all.sort(worse).filter((x) => !seen.has(x.topic) && seen.add(x.topic));
}

/** Peças acesas por nível: vermelho para problema, amarelo para atenção. */
export function litParts(findings: readonly Finding[]) {
  const of = (level: FindingLevel) => [
    ...new Set(findings.filter((x) => x.level === level).flatMap((x) => x.parts)),
  ];
  return { problem: of('problem'), warning: of('warning') };
}

const CARD_TOPICS: Partial<Record<SystemCard['key'], (topic: FindingTopic) => boolean>> = {
  battery: (t) => t.startsWith('battery.') || t.startsWith('charging.') || t === 'light.BATTERY',
  cooling: (t) => t === 'temperature' || t === 'light.TEMPERATURE',
};

/** Achados que falam do sistema de um bloco do Início ou do Diagnóstico. */
export function findingsForCard(key: SystemCard['key'], findings: readonly Finding[]): Finding[] {
  const match = CARD_TOPICS[key];
  return match ? findings.filter((x) => match(x.topic)) : [];
}

/** O bloco não pode dizer "Normal" quando outro teste do app achou problema no mesmo sistema. */
export function cardsWithFindings(
  cards: readonly SystemCard[],
  findings: readonly Finding[],
): SystemCard[] {
  return cards.map((card) => {
    const first = findingsForCard(card.key, findings)[0];
    if (!first || card.tone === 'serious') return card;
    return {
      ...card,
      detail: first.title,
      chip: copy.result.overview.chips.attention,
      tone: LEVEL_TONE[first.level],
    };
  });
}

/** Resumo do último teste de bateria, bom ou ruim, para as peças que ele mede. */
export function batteryFact(
  current: Pick<CurrentCar, 'carId' | 'origin' | 'tests'>,
  now: number,
): { at: number; values: string } | null {
  const last = carTests(current, now)[0];
  if (!last) return null;
  const values = (['resting', 'crank', 'charging'] as const).flatMap((k) => {
    const v = last[k].volts;
    return v === null ? [] : [`${copy.battery.rows[k]}: ${copy.battery.volts(v)}`];
  });
  return values.length ? { at: last.at, values: values.join(' · ') } : null;
}

export const BATTERY_TEST_PARTS: ReadonlySet<PartId> = new Set([
  'battery',
  'starter',
  'alternator',
  'belt',
]);
