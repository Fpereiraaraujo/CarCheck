import {
  assertPhysicalObdAllowed,
  CommandPolicy,
  type ExperimentalReadAccess,
  TransportError,
  type DeviceCandidate,
  type Transport,
  type TransportState,
} from '@carcheck/obd-core';

import { ClassicTransport } from './classic/ClassicTransport';

type Unsubscribe = () => void;
type Disposable = Transport & { dispose?: () => void };

/**
 * Junta BLE e Bluetooth clássico numa lista só, porque o usuário não sabe (nem precisa saber)
 * qual é o tipo do scanner. Dados e estados só passam do transporte que está conectado.
 */
export class DualTransport implements Transport {
  readonly origin = 'REAL' as const;
  private active: Transport | null = null;
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly stateListeners = new Set<(state: TransportState) => void>();
  private readonly offChildren: Unsubscribe[];

  constructor(
    private readonly ble: Disposable,
    private readonly classic: Disposable,
    readonly physicalReadAccess?: ExperimentalReadAccess,
  ) {
    this.offChildren = [ble, classic].flatMap((t) => [
      t.onData((chunk) => {
        if (this.active !== t) return;
        for (const l of this.dataListeners) l(chunk);
      }),
      t.onStateChange((state) => {
        if (this.active !== t) return;
        if (state === 'DISCONNECTED') this.active = null;
        for (const l of this.stateListeners) l(state);
      }),
    ]);
  }

  /** Procura nos dois. Só falha se os dois falharem; pareados (clássicos) vêm primeiro. */
  async scan(): Promise<DeviceCandidate[]> {
    const [classic, ble] = await Promise.allSettled([this.classic.scan(), this.ble.scan()]);
    if (classic.status === 'rejected' && ble.status === 'rejected') throw ble.reason;
    return [
      ...(classic.status === 'fulfilled' ? classic.value : []),
      ...(ble.status === 'fulfilled' ? ble.value : []),
    ];
  }

  async connect(deviceId: string): Promise<void> {
    assertPhysicalObdAllowed(this.physicalReadAccess);
    const target = ClassicTransport.owns(deviceId) ? this.classic : this.ble;
    if (this.active && this.active !== target) await this.active.disconnect();
    this.active = target;
    try {
      await target.connect(deviceId);
    } catch (error) {
      this.active = null;
      throw error;
    }
  }

  async write(bytes: Uint8Array): Promise<void> {
    assertPhysicalObdAllowed(this.physicalReadAccess);
    CommandPolicy.assertWireLine(bytes);
    if (!this.active) throw new TransportError('CONNECTION_LOST');
    return this.active.write(bytes);
  }

  onData(listener: (chunk: Uint8Array) => void): Unsubscribe {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onStateChange(listener: (state: TransportState) => void): Unsubscribe {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  async disconnect(): Promise<void> {
    await this.active?.disconnect();
  }

  dispose(): void {
    for (const off of this.offChildren) off();
    this.ble.dispose?.();
    this.classic.dispose?.();
  }
}
