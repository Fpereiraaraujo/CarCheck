import { CancelToken, ObdSession, TransportError } from '@carcheck/obd-core';
import { Elm327Emulator, VirtualClock, findScenario } from '@carcheck/obd-sim';

import { BleTransport, SCAN_SECONDS } from '@/obd/ble/BleTransport';
import type { BleAdapterState, BleCharacteristic, BleDriver, BlePeripheral } from '@/obd/ble/types';

/**
 * Biblioteca BLE falsa: anuncia aparelhos e responde às escritas com o emulador ELM327 do
 * simulador, em pedaços de 20 bytes, como uma notificação BLE de verdade.
 */
class FakeDriver implements BleDriver {
  constructor(private readonly clock: VirtualClock = new VirtualClock()) {}
  state: BleAdapterState = 'ON';
  permissions = true;
  peripherals: BlePeripheral[] = [
    { id: 'fone', name: 'Galaxy Buds', rssi: -40 },
    { id: 'obd', name: 'OBDII', rssi: -70 },
    { id: 'anon', name: null, rssi: -30 },
  ];
  chars: BleCharacteristic[] = [
    { service: 'fff0', characteristic: 'fff1', properties: ['Notify'] },
    { service: 'fff0', characteristic: 'fff2', properties: ['Write'] },
  ];
  written: string[] = [];
  connected: string | null = null;
  emulator = new Elm327Emulator(findScenario('falha-combustao'), () => 0);
  private discover = new Set<(p: BlePeripheral) => void>();
  private value = new Set<
    (e: { peripheral: string; characteristic: string; value: number[] }) => void
  >();
  private disc = new Set<(id: string) => void>();
  private pending = '';

  start = async () => undefined;
  adapterState = async () => this.state;
  requestPermissions = async () => this.permissions;
  scan = async () => {
    for (const p of this.peripherals) for (const l of this.discover) l(p);
  };
  stopScan = async () => undefined;
  onDiscover(l: (p: BlePeripheral) => void) {
    this.discover.add(l);
    return () => this.discover.delete(l);
  }
  connect = async (id: string) => {
    this.connected = id;
  };
  disconnect = async () => {
    this.connected = null;
  };
  characteristics = async () => this.chars;
  requestMtu = async () => 23;
  startNotification = async () => undefined;
  stopNotification = async () => undefined;
  write = async (_id: string, _s: string, _c: string, bytes: number[]) => {
    this.pending += String.fromCharCode(...bytes);
    let idx: number;
    while ((idx = this.pending.indexOf('\r')) >= 0) {
      const line = this.pending.slice(0, idx);
      this.pending = this.pending.slice(idx + 1);
      this.written.push(line);
      const reply = Array.from(this.emulator.handle(line).text, (ch) => ch.charCodeAt(0));
      this.clock.schedule(5, () => {
        for (let i = 0; i < reply.length; i += 20) {
          for (const l of this.value)
            l({ peripheral: 'obd', characteristic: 'FFF1', value: reply.slice(i, i + 20) });
        }
      });
    }
  };
  onValue(l: (e: { peripheral: string; characteristic: string; value: number[] }) => void) {
    this.value.add(l);
    return () => this.value.delete(l);
  }
  onDisconnect(l: (id: string) => void) {
    this.disc.add(l);
    return () => this.disc.delete(l);
  }
  dropLink() {
    for (const l of this.disc) l('obd');
  }
}

async function scan(t: BleTransport, clock: VirtualClock) {
  const p = t.scan();
  await clock.advance(SCAN_SECONDS * 1000);
  return p;
}

describe('BleTransport', () => {
  it('lista só aparelhos com nome, scanners primeiro', async () => {
    const clock = new VirtualClock();
    const t = new BleTransport(new FakeDriver(), clock);
    expect(await scan(t, clock)).toEqual([
      { id: 'obd', name: 'OBDII' },
      { id: 'fone', name: 'Galaxy Buds' },
    ]);
    expect(t.origin).toBe('REAL');
  });

  it.each([
    ['OFF', 'BLUETOOTH_OFF'],
    ['UNAUTHORIZED', 'PERMISSION_DENIED'],
    ['UNSUPPORTED', 'TRANSPORT_UNAVAILABLE'],
  ] as const)('Bluetooth %s → %s', async (state, code) => {
    const driver = new FakeDriver();
    driver.state = state;
    await expect(new BleTransport(driver, new VirtualClock()).scan()).rejects.toEqual(
      new TransportError(code),
    );
  });

  it('permissão negada → PERMISSION_DENIED', async () => {
    const driver = new FakeDriver();
    driver.permissions = false;
    await expect(new BleTransport(driver, new VirtualClock()).scan()).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('conexão direta BLE bloqueada antes do canal serial', async () => {
    const driver = new FakeDriver();
    await expect(
      new BleTransport(driver, new VirtualClock()).connect('fone'),
    ).rejects.toMatchObject({
      code: 'ADAPTER_NOT_VALIDATED',
    });
    expect(driver.written).toEqual([]);
  });
  it('sessão real BLE bloqueada antes de iniciar', async () => {
    const clock = new VirtualClock();
    const driver = new FakeDriver(clock);
    const session = new ObdSession(new BleTransport(driver, clock), clock);
    expect(await session.scan()).toEqual([]);
    expect(await session.connect('obd', new CancelToken())).toMatchObject({
      step: 'ERROR',
      code: 'ADAPTER_NOT_VALIDATED',
      recoverable: false,
    });
    expect(await session.runDiagnostic(new CancelToken(), () => undefined)).toBeNull();
    expect(driver.written).toEqual([]);
  });

  it('escrita BLE direta bloqueia bytes proibidos, leitura, sequências e buffers vazios', async () => {
    const driver = new FakeDriver();
    const transport = new BleTransport(driver, new VirtualClock());
    for (const bytes of [
      [],
      [0x30, 0x34, 0x0d],
      [0x41, 0x54, 0x5a, 0x0d],
      [0x30, 0x34, 0x0d, 0x30],
    ]) {
      await expect(transport.write(new Uint8Array(bytes))).rejects.toMatchObject({
        code: 'ADAPTER_NOT_VALIDATED',
      });
    }
    expect(driver.written).toEqual([]);
  });
});
