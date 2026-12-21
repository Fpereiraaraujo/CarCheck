import { CommandPolicy } from '../policy/commands';
import type { DataOrigin, DeviceCandidate } from '../model/types';
import {
  assertPhysicalObdAllowed,
  isOfflineOrigin,
  type Clock,
  type Transport,
  type TransportState,
  type Unsubscribe,
} from './types';

/**
 * Gravação da conversa com o scanner (formato de trace, versão 1). Cada passo é uma linha
 * enviada (`tx`) e os pedaços recebidos depois dela, com o tempo em ms desde o envio.
 * Só há o que a allowlist deixa enviar e o que o scanner respondeu: nunca VIN (modo 09 não
 * existe na allowlist), placa ou localização. O endereço Bluetooth não entra (`device.id`
 * vira "scanner").
 */
export interface Trace {
  format: 'carcheck-trace';
  version: 1;
  device: DeviceCandidate;
  /** Origem dos dados gravados (ADR 0005). Traces antigos não têm. */
  origin?: DataOrigin;
  /** Descrição livre (carro, scanner, data). Nunca VIN, placa ou localização. */
  note: string;
  steps: TraceStep[];
}

export interface TraceStep {
  tx: string;
  rx: { afterMs: number; data: string }[];
}

/** Tetos para a gravação não crescer sem limite (ex.: dados ao vivo por muito tempo). */
export const MAX_TRACE_STEPS = 3000;
export const MAX_RX_CHARS_PER_STEP = 4000;

/**
 * Envolve um transporte e grava o que passa por ele. Os dados recebidos ficam associados à
 * última linha enviada. Uma nova conexão começa uma gravação nova. Passando do teto, os
 * passos mais antigos saem (o fim da conversa é o que mais ajuda a achar um problema).
 */
export class ConversationRecorder implements Transport {
  private steps: TraceStep[] = [];
  private sentAt = 0;
  private dropped = 0;

  constructor(
    private readonly inner: Transport,
    private readonly clock: Clock,
  ) {
    inner.onData((chunk) => {
      if (this.inner.origin === 'REAL') return;
      const step = this.steps[this.steps.length - 1];
      if (!step) return;
      const used = step.rx.reduce((n, r) => n + r.data.length, 0);
      if (used >= MAX_RX_CHARS_PER_STEP) return;
      step.rx.push({
        afterMs: this.clock.now() - this.sentAt,
        data: String.fromCharCode(...chunk.subarray(0, MAX_RX_CHARS_PER_STEP - used)),
      });
    });
  }

  get physicalReadAccess() {
    return this.inner.physicalReadAccess;
  }

  get origin() {
    return this.inner.origin;
  }

  /** Quantos passos foram descartados por passar do teto. */
  get droppedSteps(): number {
    return this.dropped;
  }

  get stepCount(): number {
    return this.steps.length;
  }

  toTrace(_device: DeviceCandidate, note: string): Trace {
    return {
      format: 'carcheck-trace',
      version: 1,
      device: { id: 'scanner', name: 'scanner' },
      origin: this.inner.origin,
      note,
      steps: this.steps.map((s) => ({ tx: s.tx, rx: s.rx.map((r) => ({ ...r })) })),
    };
  }

  reset(): void {
    this.steps = [];
    this.dropped = 0;
  }

  scan() {
    return this.inner.scan();
  }

  connect(deviceId: string) {
    if (!isOfflineOrigin(this.origin)) assertPhysicalObdAllowed(this.physicalReadAccess);
    this.reset();
    return this.inner.connect(deviceId);
  }

  write(bytes: Uint8Array) {
    if (!isOfflineOrigin(this.origin)) assertPhysicalObdAllowed(this.physicalReadAccess);
    const text = CommandPolicy.assertWireLine(bytes);
    if (this.inner.origin === 'REAL') return this.inner.write(bytes);
    this.steps.push({ tx: text, rx: [] });
    if (this.steps.length > MAX_TRACE_STEPS) {
      this.steps.shift();
      this.dropped++;
    }
    this.sentAt = this.clock.now();
    return this.inner.write(bytes);
  }

  onData(listener: (chunk: Uint8Array) => void): Unsubscribe {
    return this.inner.onData(listener);
  }

  onStateChange(listener: (s: TransportState) => void): Unsubscribe {
    return this.inner.onStateChange(listener);
  }

  disconnect() {
    return this.inner.disconnect();
  }
}

export interface TraceSummary {
  /** Linhas enviadas. */
  commands: number;
  /** Pedidos à central do carro (modos 01, 03, 07, 0A). */
  ecuRequests: number;
  /** Pedidos que o carro respondeu com "NO DATA" (não tem aquela leitura). */
  noData: number;
  /** Respostas de erro do scanner ("?", CAN ERROR, BUS INIT ERROR, STOPPED, ...). */
  errors: number;
  /** Linhas sem o fim de resposta (">") gravado: o scanner não terminou de responder. */
  unanswered: number;
  /** Tempo do primeiro pedido à central (inclui a procura do protocolo), em ms. */
  firstEcuMs: number | null;
  /** Tempo típico (mediana) e o pior tempo de resposta da central, sem o primeiro pedido. */
  ecuMedianMs: number | null;
  ecuMaxMs: number | null;
}

const ERROR_RE =
  /(^|[\r\n])\?\s*($|[\r\n>])|CAN ERROR|BUS ERROR|BUS INIT:?[\s.]*ERROR|UNABLE TO CONNECT|STOPPED|BUFFER FULL|FB ERROR|DATA ERROR|RX ERROR/;

const isEcuRequest = (tx: string) => /^0[0-9A-F]/i.test(tx);

/** Tempo até o '>' (fim da resposta) de um passo; null se não chegou. */
function promptMs(step: TraceStep): number | null {
  for (const r of step.rx) if (r.data.includes('>')) return r.afterMs;
  return null;
}

/** Resumo para a tela de teste do scanner e para quem lê a gravação. Função pura. */
export function summarizeTrace(trace: Pick<Trace, 'steps'>): TraceSummary {
  let ecuRequests = 0;
  let noData = 0;
  let errors = 0;
  let unanswered = 0;
  let firstEcuMs: number | null = null;
  const times: number[] = [];
  for (const step of trace.steps) {
    const text = step.rx.map((r) => r.data).join('');
    const ms = promptMs(step);
    if (ms === null) unanswered++;
    if (ERROR_RE.test(text)) errors++;
    if (!isEcuRequest(step.tx)) continue;
    ecuRequests++;
    if (text.includes('NO DATA')) noData++;
    if (ms === null) continue;
    if (ecuRequests === 1) firstEcuMs = ms;
    else times.push(ms);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median =
    sorted.length === 0
      ? null
      : sorted.length % 2
        ? (sorted[mid] ?? null)
        : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
  return {
    commands: trace.steps.length,
    ecuRequests,
    noData,
    errors,
    unanswered,
    firstEcuMs,
    ecuMedianMs: median,
    ecuMaxMs: sorted.length ? (sorted[sorted.length - 1] ?? null) : null,
  };
}
