import { isLikelyObdName, pickSerialChannel, shortUuid } from '@/obd/ble/gattProfiles';
import type { BleCharacteristic } from '@/obd/ble/types';

const c = (
  service: string,
  characteristic: string,
  ...properties: string[]
): BleCharacteristic => ({
  service,
  characteristic,
  properties,
});
const GATT = [c('1800', '2a00', 'Read'), c('180a', '2a29', 'Read')];

describe('escolha do canal serial BLE', () => {
  it('normaliza UUID longo da base Bluetooth', () => {
    expect(shortUuid('0000FFF1-0000-1000-8000-00805F9B34FB')).toBe('fff1');
    expect(shortUuid('E7810A71-73AE-499D-8C15-FAA9AEF0C3F2')).toBe(
      'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    );
  });

  it('clone FFF0: notifica em FFF1 e escreve em FFF2 com resposta', () => {
    expect(
      pickSerialChannel([
        ...GATT,
        c('fff0', 'fff1', 'Read', 'Notify'),
        c('fff0', 'fff2', 'Write', 'WriteWithoutResponse'),
      ]),
    ).toEqual({ service: 'fff0', notify: 'fff1', write: 'fff2', withResponse: true });
  });

  it('módulo FFE0: a mesma característica notifica e escreve (sem resposta)', () => {
    expect(
      pickSerialChannel([...GATT, c('ffe0', 'ffe1', 'Notify', 'WriteWithoutResponse')]),
    ).toEqual({ service: 'ffe0', notify: 'ffe1', write: 'ffe1', withResponse: false });
  });

  it('vLinker 18F0 com UUIDs longos', () => {
    const long = (u: string) => `0000${u}-0000-1000-8000-00805f9b34fb`;
    expect(
      pickSerialChannel([
        c(long('18f0'), long('2af0'), 'Notify'),
        c(long('18f0'), long('2af1'), 'Write'),
      ]),
    ).toMatchObject({ notify: long('2af0'), write: long('2af1') });
  });

  it('aparelho desconhecido: usa qualquer serviço não padrão com notificação e escrita', () => {
    const svc = '12345678-0000-0000-0000-000000000000';
    expect(
      pickSerialChannel([...GATT, c(svc, 'aaaa', 'Indicate'), c(svc, 'bbbb', 'Write')]),
    ).toEqual({ service: svc, notify: 'aaaa', write: 'bbbb', withResponse: true });
  });

  it('sem par notificação + escrita (ex.: fone de ouvido) → null', () => {
    expect(pickSerialChannel([...GATT, c('fff0', 'fff1', 'Read')])).toBeNull();
    expect(pickSerialChannel([])).toBeNull();
  });

  it('nomes típicos de scanner são reconhecidos', () => {
    expect(isLikelyObdName('OBDII')).toBe(true);
    expect(isLikelyObdName('IOS-Vlink')).toBe(true);
    expect(isLikelyObdName('Galaxy Buds')).toBe(false);
  });
});
