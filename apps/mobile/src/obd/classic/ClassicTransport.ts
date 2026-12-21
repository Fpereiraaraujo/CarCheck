import {
  assertPhysicalObdAllowed,
  CommandPolicy,
  type ExperimentalReadAccess,
  TransportError,
  type DeviceCandidate,
  type Transport,
  type TransportState,
} from '@carcheck/obd-core';

import { isLikelyObdName } from '../ble/gattProfiles';
import type { ClassicDriver, Unsubscribe } from './types';

/** Prefixo dos ids de aparelhos clássicos, para não confundir com ids BLE na lista única. */
export const CLASSIC_ID_PREFIX = 'classic:';

/**
 * Transporte Bluetooth clássico (SPP), origem REAL. A maioria dos ELM327 baratos vendidos no
 * Brasil é desse tipo. Lista só aparelhos já pareados no Android. Não conhece comandos.
 */
export class ClassicTransport implements Transport {
  readonly origin = 'REAL' as const;
  private connected = false;
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly stateListeners = new Set<(state: TransportState) => void>();
  private readonly offDriver: Unsubscribe[];

  constructor(
    private readonly driver: ClassicDriver,
    readonly physicalReadAccess?: ExperimentalReadAccess,
  ) {
    this.offDriver = [
      driver.onData((bytes) => {
        if (!this.connected) return;
        const chunk = Uint8Array.from(bytes);
        for (const l of this.dataListeners) l(chunk);
      }),
      driver.onDisconnect(() => {
        if (!this.connected) return;
        this.connected = false;
        this.emit('DISCONNECTED');
      }),
    ];
  }

  static owns(deviceId: string): boolean {
    return deviceId.startsWith(CLASSIC_ID_PREFIX);
  }

  async scan(): Promise<DeviceCandidate[]> {
    await this.ensureReady();
    const devices = await this.driver.bondedDevices().catch(() => {
      throw new TransportError('PERMISSION_DENIED');
    });
    return devices
      .filter((d) => d.name.trim())
      .sort((a, b) => Number(isLikelyObdName(b.name)) - Number(isLikelyObdName(a.name)))
      .map((d) => ({ id: `${CLASSIC_ID_PREFIX}${d.address}`, name: d.name.trim() }));
  }

  async connect(deviceId: string): Promise<void> {
    assertPhysicalObdAllowed(this.physicalReadAccess);
    if (!ClassicTransport.owns(deviceId)) throw new TransportError('ADAPTER_INCOMPATIBLE');
    await this.ensureReady();
    this.emit('CONNECTING');
    try {
      await this.driver.connect(deviceId.slice(CLASSIC_ID_PREFIX.length));
    } catch {
      this.emit('DISCONNECTED');
      throw new TransportError('ADAPTER_NOT_RESPONDING');
    }
    this.connected = true;
    this.emit('CONNECTED');
  }

  async write(bytes: Uint8Array): Promise<void> {
    assertPhysicalObdAllowed(this.physicalReadAccess);
    CommandPolicy.assertWireLine(bytes);
    if (!this.connected) throw new TransportError('CONNECTION_LOST');
    try {
      await this.driver.write(Array.from(bytes));
    } catch {
      throw new TransportError('CONNECTION_LOST');
    }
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
    if (!this.connected) return;
    this.connected = false;
    await this.driver.disconnect().catch(() => undefined);
    this.emit('DISCONNECTED');
  }

  dispose(): void {
    for (const off of this.offDriver) off();
  }

  private async ensureReady(): Promise<void> {
    if (!(await this.driver.requestPermissions())) throw new TransportError('PERMISSION_DENIED');
    const state = await this.driver.adapterState();
    if (state === 'UNAUTHORIZED') throw new TransportError('PERMISSION_DENIED');
    if (state === 'UNSUPPORTED') throw new TransportError('TRANSPORT_UNAVAILABLE');
    if (state !== 'ON') throw new TransportError('BLUETOOTH_OFF');
  }

  private emit(state: TransportState): void {
    for (const l of this.stateListeners) l(state);
  }
}
