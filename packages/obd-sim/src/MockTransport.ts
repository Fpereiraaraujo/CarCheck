import {
  TransportError,
  type Cancel,
  type Clock,
  type DeviceCandidate,
  type Transport,
  type TransportState,
  type Unsubscribe,
} from '@carcheck/obd-core';

import { Elm327Emulator } from './Elm327Emulator';
import { DEFAULT_DEVICES, type SimScenario } from './scenario';

/** Gerador pseudoaleatório determinístico (mulberry32): mesma semente, mesmos pedaços. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MockTransportOptions {
  /** Sobrescreve a semente da fragmentação do cenário. */
  seed?: number;
  /** Sobrescreve o tamanho dos pedaços do cenário. */
  chunk?: [number, number];
}

/**
 * Transporte simulado: origem SIMULATED, ELM327 falso por trás, fragmentação e atrasos
 * configuráveis, e registro de toda linha escrita (para conferir a allowlist nos testes).
 */
export class MockTransport implements Transport {
  readonly origin = 'SIMULATED' as const;
  private state: TransportState = 'DISCONNECTED';
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly stateListeners = new Set<(s: TransportState) => void>();
  private readonly emulator: Elm327Emulator;
  private readonly random: () => number;
  private readonly writes: string[] = [];
  private inputBuffer = '';
  private busyUntil = 0;
  private connectedAt = 0;
  private readonly pending = new Set<Cancel>();

  constructor(
    readonly scenario: SimScenario,
    private readonly clock: Clock,
    private readonly options: MockTransportOptions = {},
  ) {
    this.emulator = new Elm327Emulator(scenario, () => this.clock.now() - this.connectedAt);
    this.random = seededRandom(options.seed ?? scenario.transport?.seed ?? 1);
  }

  /** Todas as linhas escritas pelo app, na ordem. */
  get writtenLines(): readonly string[] {
    return this.writes;
  }

  scan(): Promise<DeviceCandidate[]> {
    return new Promise((resolve, reject) => {
      this.later(
        this.latency * 3,
        () => {
          const scan = this.scenario.scan;
          if (scan?.error) reject(new TransportError(scan.error));
          else resolve(scan?.devices ?? DEFAULT_DEVICES);
        },
        () => reject(new TransportError('CANCELLED')),
      );
    });
  }

  connect(deviceId: string): Promise<void> {
    this.setState('CONNECTING');
    return new Promise((resolve, reject) => {
      this.later(
        this.latency * 2,
        () => {
          if (deviceId !== 'sim-obdii') {
            this.setState('DISCONNECTED');
            reject(new TransportError('ADAPTER_INCOMPATIBLE'));
            return;
          }
          this.connectedAt = this.clock.now();
          this.busyUntil = this.clock.now();
          this.setState('CONNECTED');
          resolve();
        },
        () => reject(new TransportError('CANCELLED')),
      );
    });
  }

  write(bytes: Uint8Array): Promise<void> {
    if (this.state !== 'CONNECTED') return Promise.reject(new TransportError('CONNECTION_LOST'));
    for (const b of bytes) this.inputBuffer += String.fromCharCode(b);
    let index = this.inputBuffer.indexOf('\r');
    while (index !== -1) {
      const line = this.inputBuffer.slice(0, index);
      this.inputBuffer = this.inputBuffer.slice(index + 1);
      this.writes.push(line);
      this.respond(line);
      index = this.inputBuffer.indexOf('\r');
    }
    return Promise.resolve();
  }

  onData(listener: (chunk: Uint8Array) => void): Unsubscribe {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onStateChange(listener: (s: TransportState) => void): Unsubscribe {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  disconnect(): Promise<void> {
    for (const cancel of this.pending) cancel();
    this.pending.clear();
    this.setState('DISCONNECTED');
    return Promise.resolve();
  }

  private get latency(): number {
    return this.scenario.transport?.latencyMs ?? 20;
  }

  private respond(line: string): void {
    const reply = this.emulator.handle(line);
    if (reply.delivery === 'SILENT') return;
    const extra = reply.searching ? (this.scenario.transport?.searchingMs ?? 300) : 0;
    const late = typeof reply.delivery === 'object' ? reply.delivery.lateMs : 0;
    let at = Math.max(this.clock.now(), this.busyUntil) + this.latency + extra + late;
    const bytes = Array.from(reply.text, (c) => c.charCodeAt(0));
    const cutAt = reply.delivery === 'DISCONNECT' ? Math.floor(bytes.length / 2) : bytes.length;
    const [min, max] = this.options.chunk ?? this.scenario.transport?.chunk ?? [20, 20];
    const chunkDelay = this.scenario.transport?.chunkDelayMs ?? 1;

    let offset = 0;
    while (offset < cutAt) {
      const size = Math.min(cutAt - offset, min + Math.floor(this.random() * (max - min + 1)));
      const chunk = Uint8Array.from(bytes.slice(offset, offset + size));
      this.at(at, () => this.emit(chunk));
      offset += size;
      at += chunkDelay;
    }
    if (reply.delivery === 'DISCONNECT') this.at(at, () => void this.disconnect());
    this.busyUntil = at;
  }

  private emit(chunk: Uint8Array): void {
    if (this.state !== 'CONNECTED') return;
    for (const listener of this.dataListeners) listener(chunk);
  }

  private at(time: number, fn: () => void): void {
    this.later(time - this.clock.now(), fn);
  }

  private later(ms: number, fn: () => void, onCancel?: () => void): void {
    const timer = this.clock.schedule(ms, () => {
      this.pending.delete(cancel);
      fn();
    });
    const cancel = () => {
      timer();
      onCancel?.();
    };
    this.pending.add(cancel);
  }
  private setState(state: TransportState): void {
    if (this.state === state) return;
    this.state = state;
    for (const listener of this.stateListeners) listener(state);
  }
}
