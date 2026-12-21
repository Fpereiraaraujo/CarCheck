import {
  assertPhysicalObdAllowed,
  CommandPolicy,
  type ExperimentalReadAccess,
} from '@carcheck/obd-core';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

import type { BondedDevice, ClassicAdapterState, ClassicDriver } from './types';

interface NativeClassicSerial {
  adapterState(): Promise<ClassicAdapterState>;
  bondedDevices(): Promise<BondedDevice[]>;
  connectExperimental?(address: string): Promise<void>;
  writeExperimental?(bytes: number[]): Promise<void>;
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
export function createClassicSerialDriver(access?: ExperimentalReadAccess): ClassicDriver | null {
  if (Platform.OS !== 'android') return null;
  const native = requireOptionalNativeModule<NativeClassicSerial>('CarcheckClassicSerial');
  if (!native) return null;
  return {
    requestPermissions: requestConnectPermission,
    adapterState: () => native.adapterState(),
    bondedDevices: () => native.bondedDevices(),
    connect: async (address) => {
      assertPhysicalObdAllowed(access);
      if (!native.connectExperimental) throw new Error('Native read-only bridge unavailable');
      return native.connectExperimental(address);
    },
    write: async (bytes) => {
      assertPhysicalObdAllowed(access);
      if (
        !native.writeExperimental ||
        bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 127)
      )
        throw new Error('Native read-only bridge unavailable or invalid bytes');
      CommandPolicy.assertWireLine(Uint8Array.from(bytes));
      return native.writeExperimental(bytes);
    },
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
