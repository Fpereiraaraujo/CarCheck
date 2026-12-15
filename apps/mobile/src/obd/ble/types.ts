export type Unsubscribe = () => void;

export type BleAdapterState = 'ON' | 'OFF' | 'UNAUTHORIZED' | 'UNSUPPORTED' | 'UNKNOWN';

export interface BleCharacteristic {
  service: string;
  characteristic: string;
  /** Propriedades GATT, ex.: 'Notify', 'Write', 'WriteWithoutResponse'. */
  properties: readonly string[];
}

export interface BlePeripheral {
  id: string;
  name: string | null;
  rssi: number;
}

/**
 * Fronteira com a biblioteca nativa de Bluetooth. Só `bleManagerDriver.ts` fala com ela;
 * o transporte fala com esta interface, o que permite testá-lo sem celular.
 */
export interface BleDriver {
  start(): Promise<void>;
  adapterState(): Promise<BleAdapterState>;
  /** Pede as permissões de Bluetooth do Android. Verdadeiro se todas foram concedidas. */
  requestPermissions(): Promise<boolean>;
  scan(seconds: number): Promise<void>;
  stopScan(): Promise<void>;
  onDiscover(listener: (p: BlePeripheral) => void): Unsubscribe;
  connect(id: string): Promise<void>;
  disconnect(id: string): Promise<void>;
  characteristics(id: string): Promise<BleCharacteristic[]>;
  requestMtu(id: string, mtu: number): Promise<number>;
  startNotification(id: string, service: string, characteristic: string): Promise<void>;
  stopNotification(id: string, service: string, characteristic: string): Promise<void>;
  write(
    id: string,
    service: string,
    characteristic: string,
    bytes: number[],
    withResponse: boolean,
  ): Promise<void>;
  onValue(
    listener: (e: { peripheral: string; characteristic: string; value: number[] }) => void,
  ): Unsubscribe;
  onDisconnect(listener: (peripheralId: string) => void): Unsubscribe;
}
