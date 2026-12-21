import type { ConnectionErrorCode, DataOrigin, DeviceCandidate } from '../model/types';

export type Unsubscribe = () => void;
export type Cancel = () => void;

export type TransportState = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED';

/**
 * Porta de transporte (plano técnico, seção 7.1). BLE (M3), simulador e replay implementam
 * esta interface. A origem dos dados nasce aqui e nunca é escolhida por quem chama (ADR 0005).
 */
export interface Transport {
  readonly origin: DataOrigin;
  readonly physicalReadAccess?: ExperimentalReadAccess | undefined;
  /** Procura scanners. Rejeita com `TransportError` (ex.: BLUETOOTH_OFF, PERMISSION_DENIED). */
  scan(): Promise<DeviceCandidate[]>;
  /** Conecta ao aparelho escolhido pelo usuário. Rejeita com `TransportError`. */
  connect(deviceId: string): Promise<void>;
  write(bytes: Uint8Array): Promise<void>;
  /** Os dados chegam em pedaços arbitrários (ex.: notificações BLE de até 20 bytes). */
  onData(listener: (chunk: Uint8Array) => void): Unsubscribe;
  onStateChange(listener: (state: TransportState) => void): Unsubscribe;
  disconnect(): Promise<void>;
}

/** Relógio injetável: os testes usam um relógio virtual, o app usa o real. */
export interface Clock {
  now(): number;
  schedule(ms: number, fn: () => void): Cancel;
}

export class TransportError extends Error {
  constructor(readonly code: ConnectionErrorCode) {
    super(code);
    this.name = 'TransportError';
  }
}

/** Permissão experimental local, revogada ao encerrar a sessão. Não valida hardware. */
export class ExperimentalReadAccess {
  private armed = false;
  constructor(private readonly inScope: () => boolean) {}
  get available(): boolean {
    return this.inScope();
  }
  get allowed(): boolean {
    return this.armed && this.available;
  }
  authorize(): boolean {
    this.armed = this.available;
    return this.armed;
  }
  revoke(): void {
    this.armed = false;
  }
}

export function assertPhysicalObdAllowed(access?: ExperimentalReadAccess): void {
  if (!access?.allowed) throw new TransportError('ADAPTER_NOT_VALIDATED');
}

export function canReadTransport(transport: Transport): boolean {
  return (
    isOfflineOrigin(transport.origin) ||
    (transport.origin === 'REAL' && transport.physicalReadAccess?.allowed === true)
  );
}

export function isOfflineOrigin(origin: DataOrigin): boolean {
  return origin === 'SIMULATED' || origin === 'REPLAY';
}

export function errorCodeOf(error: unknown, fallback: ConnectionErrorCode): ConnectionErrorCode {
  return error instanceof TransportError ? error.code : fallback;
}

/**
 * Sinal de cancelamento sem depender de APIs do navegador ou do Node (o núcleo é TS puro).
 */
export class CancelToken {
  private listeners = new Set<() => void>();
  private _cancelled = false;

  get cancelled(): boolean {
    return this._cancelled;
  }

  cancel(): void {
    if (this._cancelled) return;
    this._cancelled = true;
    for (const fn of this.listeners) fn();
    this.listeners.clear();
  }

  onCancel(fn: () => void): Unsubscribe {
    if (this._cancelled) {
      fn();
      return () => undefined;
    }
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
