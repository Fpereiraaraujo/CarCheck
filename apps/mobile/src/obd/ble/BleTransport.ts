import {
  assertPhysicalObdAllowed,
  CommandPolicy,
  type ExperimentalReadAccess,
  TransportError,
  type Clock,
  type DeviceCandidate,
  type Transport,
  type TransportState,
} from '@carcheck/obd-core';

import { isLikelyObdName, pickSerialChannel, type SerialChannel } from './gattProfiles';
import type { BleDriver, BlePeripheral, Unsubscribe } from './types';

export const SCAN_SECONDS = 6;
/** Pedido de MTU maior (Android). Se o aparelho recusar, segue com 20 bytes por escrita. */
const PREFERRED_MTU = 185;
const DEFAULT_CHUNK = 20;

/**
 * Transporte BLE de verdade (origem REAL). Fala com o adaptador ELM327 como uma porta serial:
 * escreve na característica de escrita e recebe os bytes pela de notificação. Não conhece
 * comandos: quem decide o que é escrito é o núcleo, pela allowlist.
 */
export class BleTransport implements Transport {
  readonly origin = 'REAL' as const;
  private started = false;
  private peripheralId: string | null = null;
  private serial: SerialChannel | null = null;
  private chunkSize = DEFAULT_CHUNK;
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly stateListeners = new Set<(state: TransportState) => void>();
  private readonly offDriver: Unsubscribe[];

  constructor(
    private readonly driver: BleDriver,
    private readonly clock: Clock,
    readonly physicalReadAccess?: ExperimentalReadAccess,
  ) {
    this.offDriver = [
      driver.onValue((e) => {
        if (
          e.peripheral !== this.peripheralId ||
          !this.serial ||
          e.characteristic.toLowerCase() !== this.serial.notify.toLowerCase()
        )
          return;
        const chunk = Uint8Array.from(e.value);
        for (const l of this.dataListeners) l(chunk);
      }),
      driver.onDisconnect((id) => {
        if (id !== this.peripheralId) return;
        this.peripheralId = null;
        this.serial = null;
        this.emit('DISCONNECTED');
      }),
    ];
  }

  async scan(): Promise<DeviceCandidate[]> {
    await this.ensureReady();
    const found = new Map<string, BlePeripheral>();
    const off = this.driver.onDiscover((p) => {
      // Aparelho sem nome não dá para o usuário reconhecer; scanners ELM327 anunciam nome.
      if (p.name && p.name.trim()) found.set(p.id, p);
    });
    try {
      await this.driver.scan(SCAN_SECONDS);
      await new Promise<void>((resolve) => this.clock.schedule(SCAN_SECONDS * 1000, resolve));
    } finally {
      off();
      await this.driver.stopScan().catch(() => undefined);
    }
    return [...found.values()]
      .sort(
        (a, b) =>
          Number(isLikelyObdName(b.name ?? '')) - Number(isLikelyObdName(a.name ?? '')) ||
          b.rssi - a.rssi,
      )
      .map((p) => ({ id: p.id, name: (p.name ?? '').trim() }));
  }

  async connect(deviceId: string): Promise<void> {
    assertPhysicalObdAllowed(this.physicalReadAccess);
    await this.ensureReady();
    this.emit('CONNECTING');
    try {
      await this.driver.connect(deviceId);
    } catch {
      this.emit('DISCONNECTED');
      throw new TransportError('ADAPTER_NOT_RESPONDING');
    }
    const serial = pickSerialChannel(await this.driver.characteristics(deviceId).catch(() => []));
    if (!serial) {
      await this.driver.disconnect(deviceId).catch(() => undefined);
      this.emit('DISCONNECTED');
      throw new TransportError('ADAPTER_INCOMPATIBLE');
    }
    try {
      await this.driver.startNotification(deviceId, serial.service, serial.notify);
    } catch {
      await this.driver.disconnect(deviceId).catch(() => undefined);
      this.emit('DISCONNECTED');
      throw new TransportError('ADAPTER_INCOMPATIBLE');
    }
    const mtu = await this.driver.requestMtu(deviceId, PREFERRED_MTU).catch(() => 23);
    this.chunkSize = Math.max(DEFAULT_CHUNK, Math.min(mtu - 3, 180));
    this.peripheralId = deviceId;
    this.serial = serial;
    this.emit('CONNECTED');
  }

  async write(bytes: Uint8Array): Promise<void> {
    assertPhysicalObdAllowed(this.physicalReadAccess);
    CommandPolicy.assertWireLine(bytes);
    const id = this.peripheralId;
    const serial = this.serial;
    if (!id || !serial) throw new TransportError('CONNECTION_LOST');
    for (let i = 0; i < bytes.length; i += this.chunkSize) {
      const part = Array.from(bytes.subarray(i, i + this.chunkSize));
      try {
        await this.driver.write(id, serial.service, serial.write, part, serial.withResponse);
      } catch {
        throw new TransportError('CONNECTION_LOST');
      }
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
    const id = this.peripheralId;
    const serial = this.serial;
    this.peripheralId = null;
    this.serial = null;
    if (!id) return;
    if (serial)
      await this.driver.stopNotification(id, serial.service, serial.notify).catch(() => undefined);
    await this.driver.disconnect(id).catch(() => undefined);
    this.emit('DISCONNECTED');
  }

  /** Para de ouvir a biblioteca nativa. */
  dispose(): void {
    for (const off of this.offDriver) off();
  }

  private async ensureReady(): Promise<void> {
    if (!(await this.driver.requestPermissions())) throw new TransportError('PERMISSION_DENIED');
    if (!this.started) {
      await this.driver.start();
      this.started = true;
    }
    const state = await this.driver.adapterState();
    if (state === 'UNAUTHORIZED') throw new TransportError('PERMISSION_DENIED');
    if (state === 'UNSUPPORTED') throw new TransportError('TRANSPORT_UNAVAILABLE');
    if (state !== 'ON') throw new TransportError('BLUETOOTH_OFF');
  }

  private emit(state: TransportState): void {
    for (const l of this.stateListeners) l(state);
  }
}
