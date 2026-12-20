import { safetySessionStatus } from '@carcheck/obd-core';
import type { ConnectionErrorCode } from '@carcheck/obd-core';
import type { ObdService, ObdViewState } from './ObdService';

/**
 * Usado quando não há transporte de scanner e a demonstração não é permitida (build de
 * produção sem o módulo nativo de Bluetooth, ex.: build antigo ou Jest). Nunca gera resultado: qualquer tentativa termina em
 * TRANSPORT_UNAVAILABLE, para que nenhum diagnóstico fictício pareça vir de um carro.
 */
export class UnavailableObdService implements ObdService {
  private state: ObdViewState = {
    mode: 'UNAVAILABLE',
    origin: 'REAL',
    connection: { step: 'IDLE' },
    safety: safetySessionStatus({ step: 'IDLE' }, 'REAL'),
    diagnostic: { status: 'IDLE' },
    lastResult: null,
    live: { status: 'IDLE' },
    clear: { status: 'IDLE' },
    adapter: null,
  };
  private readonly listeners = new Set<() => void>();

  constructor(private readonly reason: ConnectionErrorCode = 'TRANSPORT_UNAVAILABLE') {}

  getState = (): ObdViewState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  startScan(): void {
    this.state = {
      ...this.state,
      connection: { step: 'ERROR', code: this.reason, recoverable: false },
      safety: safetySessionStatus({ step: 'ERROR', code: this.reason, recoverable: false }, 'REAL'),
    };
    for (const listener of this.listeners) listener();
  }

  connect(): void {
    this.startScan();
  }

  runDiagnostic(): void {
    this.startScan();
  }

  beginPurchaseInspection(requestAt: number, candidateId: string): boolean {
    this.state = { ...this.state, purchaseInspection: { requestAt, candidateId } };
    for (const listener of this.listeners) listener();
    return true;
  }

  startLive(): void {
    this.startScan();
  }

  stopLive(): void {}

  clearTroubleCodes(): void {
    this.startScan();
  }

  resetClear(): void {}

  probeModules(): Promise<null> {
    this.startScan();
    return Promise.resolve(null);
  }

  readFreezeFrame(): Promise<null> {
    this.startScan();
    return Promise.resolve(null);
  }

  readTripSample(): Promise<null> {
    return Promise.resolve(null);
  }

  readMonitorTests(): Promise<null> {
    this.startScan();
    return Promise.resolve(null);
  }

  readVoltage(): Promise<null> {
    this.startScan();
    return Promise.resolve(null);
  }

  setLiveExtras(): void {}

  droppedLiveExtras(): readonly never[] {
    return [];
  }

  cancel(): void {}

  disconnect(): void {
    this.state = {
      ...this.state,
      connection: { step: 'IDLE' },
      safety: safetySessionStatus({ step: 'IDLE' }, 'REAL'),
      purchaseInspection: null,
    };
    for (const listener of this.listeners) listener();
  }

  dispose(): void {
    this.listeners.clear();
  }

  exportConversation(): null {
    return null;
  }
}
