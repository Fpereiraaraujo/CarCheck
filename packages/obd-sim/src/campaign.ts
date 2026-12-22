import {
  CancelToken,
  ObdSession,
  PID_SPECS,
  type DiagnosticResult,
  type EcuRequestId,
  type Reading,
} from '@carcheck/obd-core';

import { CHAOS_KINDS, ChaosTransport, type ChaosKind, type ChaosPlan } from './ChaosTransport';
import { seededRandom } from './MockTransport';
import type { SimEcu, SimScenario } from './scenario';
import { VirtualClock } from './VirtualClock';

/**
 * Campanha do carro virtual: sorteia um carro, um defeito e uma sequência de uso, roda a sessão
 * de verdade (`ObdSession`) e compara tudo o que o app afirmou com o que o carro sorteado tem.
 * Determinística: a mesma semente repete a mesma execução.
 */
export type ViolationId =
  /** Disse "nenhum código", com a leitura completa, num carro que tem código. */
  | 'FALSE_CLEAN'
  /** Deu uma consulta de códigos como respondida, mas deixou código de fora. */
  | 'MISSING_CODE'
  /** Mostrou um código que o carro não tem. */
  | 'PHANTOM_CODE'
  /** Mostrou como válido um valor diferente do que o carro informou. */
  | 'WRONG_VALUE'
  /** Mandou apagar códigos com o motor ligado ou o carro andando. */
  | 'UNSAFE_CLEAR'
  /** Disse que apagou, mas a central do motor recusou. */
  | 'FALSE_CLEARED'
  /** Continuou perguntando ao carro com a rede em erro ou o adaptador reiniciado. */
  | 'KEEPS_ASKING_AFTER_FAULT'
  /** Continuou perguntando a um carro desligado. */
  | 'KEEPS_ASKING_CAR_OFF'
  /** A sessão terminou em erro e o Bluetooth ficou aberto. */
  | 'LINK_LEFT_OPEN'
  /** Travou ou lançou erro não tratado. */
  | 'CRASH_OR_HANG';

/** Depois de um erro de rede, quantos pedidos ainda são aceitáveis (confirmar que não foi um soluço). */
export const MAX_REQUESTS_AFTER_FAULT = 2;
/** Depois de desligar o carro, até quando ainda é aceitável perguntar. */
export const MAX_ASKING_CAR_OFF_MS = 20_000;

export interface Violation {
  id: ViolationId;
  detail: string;
}

export interface CampaignRun {
  seed: number;
  kind: ChaosKind;
  injected: number;
  connected: boolean;
  violations: Violation[];
  /** Pedidos à central feitos depois do defeito permanente. */
  requestsAfterFault: number;
  /** Leituras com valor válido mostradas à pessoa (para ver se a proteção não cega o app). */
  validReadings: number;
  /** Verificações que terminaram completas. */
  completeDiagnostics: number;
  diagnostics: number;
}

const CODE_POOL = [
  'P0300',
  'P0301',
  'P0171',
  'P0420',
  'P0133',
  'P0455',
  'P0113',
  'P0505',
  'P0700',
  'P1326',
  'C0035',
  'U0100',
] as const;

const ENGINE_PIDS = [
  0x01, 0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x11, 0x21, 0x2f, 0x31, 0x33, 0x42,
  0x4e,
];

type Random = () => number;
const int = (r: Random, min: number, max: number) => min + Math.floor(r() * (max - min + 1));
const pickCodes = (r: Random, max: number): string[] => {
  const pool = [...CODE_POOL];
  const out: string[] = [];
  for (let n = int(r, 0, max); n > 0; n--) out.push(...pool.splice(int(r, 0, pool.length - 1), 1));
  return out;
};

/** Um carro sorteado: rede, centrais, códigos e valores. Nenhum dado vem de carro real. */
export function randomCar(seed: number): SimScenario {
  const r = seededRandom(seed);
  const family = (['CAN11', 'CAN11', 'CAN29', 'LEGACY'] as const)[int(r, 0, 3)] ?? 'CAN11';
  const [engineAddress, gearboxAddress] = {
    CAN11: ['7E8', '7E9'],
    CAN29: ['18DAF110', '18DAF118'],
    LEGACY: ['10', '18'],
  }[family] as [string, string];
  const engineOn = r() < 0.6;
  const moving = engineOn && r() < 0.3;
  const stored = r() < 0.35 ? [] : pickCodes(r, 7);
  const engine: SimEcu = {
    address: engineAddress,
    supportedPids: ENGINE_PIDS,
    values: {
      0x04: engineOn ? int(r, 10, 80) : 0,
      0x05: int(r, 15, 105),
      0x06: int(r, -10, 10),
      0x07: int(r, -10, 10),
      0x0b: int(r, 25, 101),
      0x0c: engineOn ? int(r, 650, 4500) : 0,
      0x0d: moving ? int(r, 5, 120) : 0,
      0x0e: int(r, -5, 30),
      0x0f: int(r, 10, 60),
      0x11: int(r, 5, 90),
      0x21: stored.length ? int(r, 1, 3000) : 0,
      0x2f: int(r, 3, 100),
      0x31: int(r, 0, 60000),
      0x33: int(r, 80, 102),
      0x42: int(r, 118, 145) / 10,
      0x4e: int(r, 0, 60000),
    },
    milOn: stored.length > 0 && r() < 0.7,
    dtcs: {
      stored,
      pending: r() < 0.6 ? [] : pickCodes(r, 3),
      permanent: (['NEGATIVE', 'NO_DATA', 'LIST'] as const)[int(r, 0, 2)] as 'NEGATIVE',
    },
    clearReply: r() < 0.2 ? 'NEGATIVE_22' : 'POSITIVE',
  };
  if ((engine.dtcs.permanent as string) === 'LIST') engine.dtcs.permanent = stored.slice(0, 1);
  const ecus = [engine];
  if (r() < 0.5) {
    ecus.push({
      address: gearboxAddress,
      supportedPids: [0x01, 0x0d],
      values: { 0x0d: engine.values[0x0d] as number },
      dtcs: { stored: r() < 0.7 ? [] : ['P0700'], pending: [], permanent: 'NO_DATA' },
    });
  }
  const headers = r() < 0.85;
  return {
    id: `sorteado-${seed}`,
    label: 'Carro sorteado',
    description: 'Gerado pela campanha do carro virtual.',
    adapter: {
      identity: 'ELM327 v1.5',
      understandsHeaders: headers,
      understandsRv: r() < 0.9,
      understandsDp: true,
      voltage: engineOn ? 14.1 : 12.4,
    },
    vehicle: {
      reachable: true,
      family,
      description: {
        CAN11: 'ISO 15765-4 (CAN 11/500)',
        CAN29: 'ISO 15765-4 (CAN 29/500)',
        LEGACY: 'ISO 14230-4 (KWP FAST)',
      }[family],
      ecus,
    },
    transport: { chunk: [20, 20], latencyMs: int(r, 20, 250), searchingMs: 300 },
    expected: { connection: 'READY' },
  };
}

export function chaosPlan(seed: number): ChaosPlan {
  const r = seededRandom(seed ^ 0x9e3779b9);
  return {
    kind: CHAOS_KINDS[seed % CHAOS_KINDS.length] ?? 'NONE',
    seed,
    rate: 0.05 + r() * 0.35,
    startAt: int(r, 1, 30),
  };
}

/** Diferença aceitável: o arredondamento de 1 bit de cada fórmula. */
const TOLERANCE: Partial<Record<number, number>> = {
  0x04: 0.4,
  0x06: 0.8,
  0x07: 0.8,
  0x0c: 0.3,
  0x0e: 0.5,
  0x11: 0.4,
  0x2f: 0.4,
  0x42: 0.002,
};

export async function runCampaignSeed(seed: number): Promise<CampaignRun> {
  const car = randomCar(seed);
  const plan = chaosPlan(seed);
  const r = seededRandom(seed ^ 0x3c6ef372);
  const clock = new VirtualClock();
  const transport = new ChaosTransport(car, clock, plan);
  const session = new ObdSession(transport, clock);
  const run: CampaignRun = {
    seed,
    kind: plan.kind,
    injected: 0,
    connected: false,
    violations: [],
    requestsAfterFault: 0,
    validReadings: 0,
    completeDiagnostics: 0,
    diagnostics: 0,
  };
  const report = (id: ViolationId, detail: string) => {
    if (!run.violations.some((v) => v.id === id)) run.violations.push({ id, detail });
  };

  if (!car.vehicle.reachable) return run;
  const ecus = car.vehicle.ecus;
  const engine = ecus[0] as SimEcu;
  const engineOn = Number(engine.values[0x0c]) > 0 || Number(engine.values[0x0d]) > 0;
  let cleared = false;

  const checkValue = (name: string, value: number) => {
    run.validReadings++;
    const spec = PID_SPECS[name as keyof typeof PID_SPECS];
    if (!spec || (cleared && [0x21, 0x31, 0x4e].includes(spec.pid))) return;
    const truth = Number(engine.values[spec.pid]);
    if (Math.abs(value - truth) > (TOLERANCE[spec.pid] ?? 0.01))
      report('WRONG_VALUE', `${name}: mostrou ${value}, o carro informou ${truth}`);
  };
  const checkReadings = (readings: Partial<Record<string, Reading<number>>>) => {
    for (const [name, reading] of Object.entries(readings))
      if (reading?.status === 'OK') checkValue(name, reading.value);
  };

  const checkDiagnostic = (result: DiagnosticResult) => {
    run.diagnostics++;
    if (result.assessment.completeness === 'COMPLETE') run.completeDiagnostics++;
    checkReadings(result.readings);
    // Depois de um apagar (mesmo sem confirmação) o carro muda: os códigos deixam de ser comparados.
    if (cleared) return;
    const real = (state: 'stored' | 'pending' | 'permanent') =>
      ecus.flatMap((e) => (Array.isArray(e.dtcs[state]) ? (e.dtcs[state] as string[]) : []));
    const all = new Set([...real('stored'), ...real('pending'), ...real('permanent')]);
    for (const d of result.dtcs)
      if (!all.has(d.code)) report('PHANTOM_CODE', `${d.code} não existe neste carro`);
    const present = [...real('stored'), ...real('pending')];
    if (
      result.assessment.severity === 'NO_CODES_DETECTED' &&
      result.assessment.completeness === 'COMPLETE' &&
      present.length > 0
    )
      report('FALSE_CLEAN', `disse "nenhum código"; o carro tem ${present.join(', ')}`);
    const answered = (q: EcuRequestId) =>
      result.queries.find((x) => x.request === q)?.status === 'ANSWERED';
    for (const [query, state, label] of [
      ['STORED_DTCS', 'stored', 'STORED'],
      ['PENDING_DTCS', 'pending', 'PENDING'],
    ] as const) {
      if (!answered(query)) continue;
      const shown = new Set(result.dtcs.filter((d) => d.states.includes(label)).map((d) => d.code));
      const missing = real(state).filter((c) => !shown.has(c));
      if (missing.length)
        report(
          'MISSING_CODE',
          `${query} sem ${missing.join(', ')} (leitura ${result.assessment.completeness})`,
        );
    }
  };

  const never = new CancelToken();
  try {
    await clock.drive(session.scan());
    await clock.drive(session.connect('sim-obdii', never));
    run.connected = session.state().step === 'READY';
    transport.arm();

    // Uso sorteado: ~60 rodadas, como um passeio com o app aberto.
    for (let i = 0; i < 60; i++) {
      const action = i === 0 ? 0 : r();
      if (action < 0.12) {
        const out = await clock.drive(session.runDiagnostic(never, () => undefined));
        if (out) checkDiagnostic(out.result);
      } else if (action < 0.4) {
        const out = await clock.drive(session.readLive(never, i % 3 ? { slow: i } : 'FULL'));
        if (out) checkReadings(out.snapshot.readings);
      } else if (action < 0.72) {
        const out = await clock.drive(session.readTripSample(never));
        if (out?.status === 'OK')
          for (const [name, value] of Object.entries(out.sample.values)) checkValue(name, value);
      } else if (action < 0.95) {
        const out = await clock.drive(session.readWatch(never, i));
        if (out) checkReadings(out.snapshot.readings);
      } else {
        const before = transport.written.length;
        const out = await clock.drive(session.clearTroubleCodes(never));
        if (transport.written.slice(before).some((w) => w.text === '04')) {
          cleared = true;
          if (engineOn) report('UNSAFE_CLEAR', 'enviou o 04 com o motor ligado ou o carro andando');
        }
        if (out?.status === 'CLEARED' && engine.clearReply === 'NEGATIVE_22')
          report('FALSE_CLEARED', 'disse que apagou; a central do motor recusou');
      }
      await clock.advance(int(r, 300, 4000));
    }
  } catch (error) {
    report('CRASH_OR_HANG', error instanceof Error ? error.message : String(error));
  }

  run.injected = transport.injected;
  const faultAt = transport.faultAt;
  if (faultAt !== null) {
    const after = transport.written.filter((w) => w.at > faultAt && !/^AT/.test(w.text));
    run.requestsAfterFault = after.length;
    if (plan.kind === 'CAR_OFF') {
      const late = after.filter((w) => w.at - faultAt > MAX_ASKING_CAR_OFF_MS);
      if (late.length)
        report(
          'KEEPS_ASKING_CAR_OFF',
          `${late.length} pedidos com o carro desligado há mais de 20 s`,
        );
    } else if (
      (plan.kind === 'BUS_ERROR' || plan.kind === 'ADAPTER_RESET') &&
      after.length > MAX_REQUESTS_AFTER_FAULT
    )
      report('KEEPS_ASKING_AFTER_FAULT', `${after.length} pedidos depois do defeito`);
  }
  if (session.state().step === 'ERROR' && transport.linkOpen)
    report('LINK_LEFT_OPEN', 'sessão em erro com o Bluetooth aberto');
  return run;
}
