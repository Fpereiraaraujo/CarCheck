import { requireOptionalNativeModule, type EventSubscription } from 'expo';

import type { BleAdapterState, BleCharacteristic, BleDriver, BlePeripheral } from './types';

/** Módulo local `modules/ble-serial` (só iPhone, ADR 0027). */
interface NativeBleSerial {
  adapterState(): Promise<BleAdapterState>;
  startScan(): Promise<void>;
  stopScan(): Promise<void>;
  connect(id: string): Promise<void>;
  disconnect(): Promise<void>;
  characteristics(): Promise<BleCharacteristic[]>;
  setNotify(service: string, characteristic: string, on: boolean): Promise<void>;
  write(
    service: string,
    characteristic: string,
    bytes: number[],
    withResponse: boolean,
  ): Promise<void>;
  addListener(event: 'onDiscover', listener: (p: BlePeripheral) => void): EventSubscription;
  addListener(
    event: 'onValue',
    listener: (e: { peripheral: string; characteristic: string; value: number[] }) => void,
  ): EventSubscription;
  addListener(
    event: 'onDisconnect',
    listener: (e: { peripheral: string }) => void,
  ): EventSubscription;
}

/** MTU mínimo do BLE. O maior comando da allowlist cabe inteiro numa escrita, como a trava exige. */
const BASE_MTU = 23;

/** Devolve null sem o módulo nativo (Jest, build sem rebuild): o app cai no serviço indisponível. */
export function createIosBleDriver(): BleDriver | null {
  const native = requireOptionalNativeModule<NativeBleSerial>('CarcheckBleSerial');
  if (!native) return null;
  return {
    start: async () => undefined,
    // No iPhone a permissão é pedida pelo sistema na primeira consulta de estado.
    requestPermissions: async () => true,
    adapterState: () => native.adapterState(),
    scan: () => native.startScan(),
    stopScan: () => native.stopScan(),
    onDiscover: (listener) => {
      const sub = native.addListener('onDiscover', listener);
      return () => sub.remove();
    },
    connect: (id) => native.connect(id),
    disconnect: () => native.disconnect(),
    characteristics: () => native.characteristics(),
    requestMtu: async () => BASE_MTU,
    startNotification: (_id, s, c) => native.setNotify(s, c, true),
    stopNotification: (_id, s, c) => native.setNotify(s, c, false),
    write: (_id, s, c, bytes, withResponse) => native.write(s, c, bytes, withResponse),
    onValue: (listener) => {
      const sub = native.addListener('onValue', listener);
      return () => sub.remove();
    },
    onDisconnect: (listener) => {
      const sub = native.addListener('onDisconnect', (e) => listener(e.peripheral));
      return () => sub.remove();
    },
  };
}
