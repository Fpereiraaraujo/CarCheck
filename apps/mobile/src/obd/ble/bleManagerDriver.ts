import {
  assertPhysicalObdAllowed,
  CommandPolicy,
  type ExperimentalReadAccess,
} from '@carcheck/obd-core';
import { PermissionsAndroid, Platform } from 'react-native';
import type BleManagerDefault from 'react-native-ble-manager';

import type { BleAdapterState, BleDriver } from './types';

type BleManagerType = typeof BleManagerDefault;

/**
 * Carrega a biblioteca nativa sob demanda. Sem o módulo nativo (Jest, Expo Go, build antigo
 * sem rebuild) devolve null e o app cai no serviço indisponível, sem quebrar.
 */
function loadBleManager(): BleManagerType | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    const mod = require('react-native-ble-manager') as { default: BleManagerType };
    return mod.default;
  } catch {
    return null;
  }
}

async function requestAndroidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const version =
    typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
  const wanted =
    version >= 31
      ? [
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
}

const STATE: Record<string, BleAdapterState> = {
  on: 'ON',
  off: 'OFF',
  turning_on: 'OFF',
  turning_off: 'OFF',
  unauthorized: 'UNAUTHORIZED',
  unsupported: 'UNSUPPORTED',
};

export function createBleManagerDriver(access?: ExperimentalReadAccess): BleDriver | null {
  const ble = loadBleManager();
  if (!ble) return null;
  return {
    start: () => ble.start({ showAlert: false }),
    adapterState: async () => STATE[await ble.checkState()] ?? 'UNKNOWN',
    requestPermissions: requestAndroidPermissions,
    scan: (seconds) => ble.scan({ seconds }),
    stopScan: () => ble.stopScan(),
    onDiscover: (listener) => {
      const sub = ble.onDiscoverPeripheral((p) =>
        listener({ id: p.id, name: p.name ?? p.advertising?.localName ?? null, rssi: p.rssi }),
      );
      return () => sub.remove();
    },
    connect: async (id) => {
      assertPhysicalObdAllowed(access);
      return ble.connect(id);
    },
    disconnect: (id) => ble.disconnect(id),
    characteristics: async (id) => {
      const info = await ble.retrieveServices(id);
      return (info.characteristics ?? []).map((c) => ({
        service: c.service,
        characteristic: c.characteristic,
        properties: Object.keys(c.properties),
      }));
    },
    requestMtu: (id, mtu) => ble.requestMTU(id, mtu),
    startNotification: (id, s, c) => ble.startNotification(id, s, c),
    stopNotification: (id, s, c) => ble.stopNotification(id, s, c),
    write: async (id, s, c, bytes, withResponse) => {
      assertPhysicalObdAllowed(access);
      if (bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 127))
        throw new Error('Invalid wire bytes');
      CommandPolicy.assertWireLine(Uint8Array.from(bytes));
      return withResponse
        ? ble.write(id, s, c, bytes, bytes.length)
        : ble.writeWithoutResponse(id, s, c, bytes, bytes.length);
    },
    onValue: (listener) => {
      const sub = ble.onDidUpdateValueForCharacteristic((e) =>
        listener({
          peripheral: e.peripheral,
          characteristic: e.characteristic,
          value: [...e.value],
        }),
      );
      return () => sub.remove();
    },
    onDisconnect: (listener) => {
      const sub = ble.onDisconnectPeripheral((e) => listener(e.peripheral));
      return () => sub.remove();
    },
  };
}
