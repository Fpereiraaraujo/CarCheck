import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/** O que o Android informa sobre o Bluetooth que os aplicativos podem usar. */
export interface AdapterInfo {
  present: boolean;
  /** Código do Android: 10 desligado, 11 ligando, 12 ligado, 13 desligando; -1 sem informação. */
  state: number;
  /** Só nomes; o endereço não sai do módulo nativo. */
  paired: string[];
}

interface NativeAdapter {
  adapterInfo?(): Promise<AdapterInfo>;
  turnOn?(): Promise<boolean>;
}

const native = (): NativeAdapter | null =>
  requireOptionalNativeModule<NativeAdapter>('CarcheckClassicSerial');

/** Até o Android 11 o próprio aplicativo pode ligar o Bluetooth, a pedido da pessoa. */
export const canTurnBluetoothOn = (): boolean =>
  Platform.OS === 'android' && Number(Platform.Version) < 31;

export async function readAdapterInfo(): Promise<AdapterInfo | null> {
  try {
    return (await native()?.adapterInfo?.()) ?? null;
  } catch {
    return null;
  }
}

export async function turnBluetoothOn(): Promise<boolean> {
  try {
    return (await native()?.turnOn?.()) ?? false;
  } catch {
    return false;
  }
}
