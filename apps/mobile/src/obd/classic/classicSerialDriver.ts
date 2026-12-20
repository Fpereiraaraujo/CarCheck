import { assertPhysicalObdAllowed } from '@carcheck/obd-core';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

import type { BondedDevice, ClassicAdapterState, ClassicDriver } from './types';

interface NativeClassicSerial {
  adapterState(): Promise<ClassicAdapterState>;
  bondedDevices(): Promise<BondedDevice[]>;
  connect(address: string): Promise<void>;
  write(bytes: number[]): Promise<void>;
  disconnect(): Promise<void>;
  addListener(event: 'onData', listener: (e: { bytes: number[] }) => void): EventSubscription;
  addListener(event: 'onDisconnect', listener: () => void): EventSubscription;
}

async function requestConnectPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const version =
    typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
  // Antes do Android 12 a permissão BLUETOOTH é concedida na instalação.
  if (version < 31) return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Driver do módulo nativo local. Devolve null sem o módulo (Jest, iOS, build antigo sem
 * rebuild): o app segue só com BLE.
 */
export function createClassicSerialDriver(): ClassicDriver | null {
  if (Platform.OS !== 'android') return null;
  const native = requireOptionalNativeModule<NativeClassicSerial>('CarcheckClassicSerial');
  if (!native) return null;
  return {
    requestPermissions: requestConnectPermission,
    adapterState: () => native.adapterState(),
    bondedDevices: () => native.bondedDevices(),
    connect: async () => assertPhysicalObdAllowed(),
    write: async () => assertPhysicalObdAllowed(),
    disconnect: () => native.disconnect(),
    onData: (listener) => {
      const sub = native.addListener('onData', (e) => listener(e.bytes));
      return () => sub.remove();
    },
    onDisconnect: (listener) => {
      const sub = native.addListener('onDisconnect', listener);
      return () => sub.remove();
    },
  };
}
