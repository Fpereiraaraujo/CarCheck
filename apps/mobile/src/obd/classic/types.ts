export type Unsubscribe = () => void;

export type ClassicAdapterState = 'ON' | 'OFF' | 'UNAUTHORIZED' | 'UNSUPPORTED';

export interface BondedDevice {
  address: string;
  name: string;
}

/**
 * Fronteira com o módulo nativo de Bluetooth clássico (modules/classic-serial). Só
 * `classicSerialDriver.ts` fala com ele; o transporte usa esta interface e é testado sem celular.
 */
export interface ClassicDriver {
  /** Pede BLUETOOTH_CONNECT (Android 12+). Verdadeiro se concedida. */
  requestPermissions(): Promise<boolean>;
  adapterState(): Promise<ClassicAdapterState>;
  /** Aparelhos já pareados nas configurações do Android (sem descoberta). */
  bondedDevices(): Promise<BondedDevice[]>;
  connect(address: string): Promise<void>;
  write(bytes: number[]): Promise<void>;
  disconnect(): Promise<void>;
  onData(listener: (bytes: number[]) => void): Unsubscribe;
  onDisconnect(listener: () => void): Unsubscribe;
}
