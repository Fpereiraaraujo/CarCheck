import { CancelToken, CommandPolicy, ObdSession, TransportError } from '@carcheck/obd-core';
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

  it('aparelho sem canal serial → ADAPTER_INCOMPATIBLE e desconecta', async () => {
    const driver = new FakeDriver();
    driver.chars = [{ service: '1800', characteristic: '2a00', properties: ['Read'] }];
    await expect(
      new BleTransport(driver, new VirtualClock()).connect('fone'),
    ).rejects.toMatchObject({ code: 'ADAPTER_INCOMPATIBLE' });
    expect(driver.connected).toBeNull();
  });

  it('sessão completa do núcleo sobre o BLE falso: resultado REAL, só comandos permitidos', async () => {
    const clock = new VirtualClock();
    const driver = new FakeDriver(clock);
    const session = new ObdSession(new BleTransport(driver, clock), clock);
    const scanning = session.scan();
    await clock.advance(SCAN_SECONDS * 1000);
    await scanning;
    const state = await clock.drive(session.connect('obd', new CancelToken()));
    expect(state.step).toBe('READY');
    const outcome = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    expect(outcome?.result.origin).toBe('REAL');
    expect(outcome?.result.dtcs.map((d) => d.code)).toContain('P0301');
    expect(driver.written.length).toBeGreaterThan(5);
    expect(driver.written.every((l) => CommandPolicy.isAllowedLine(l))).toBe(true);
  });

  it('queda do link avisa DISCONNECTED e escrita depois falha com CONNECTION_LOST', async () => {
    const driver = new FakeDriver();
    const t = new BleTransport(driver, new VirtualClock());
    const states: string[] = [];
    t.onStateChange((s) => states.push(s));
    await t.connect('obd');
    driver.dropLink();
    expect(states).toEqual(['CONNECTING', 'CONNECTED', 'DISCONNECTED']);
    await expect(t.write(new Uint8Array([0x41]))).rejects.toMatchObject({
      code: 'CONNECTION_LOST',
    });
  });

  it('ignora notificações de outro aparelho ou característica', async () => {
    const driver = new FakeDriver();
    const t = new BleTransport(driver, new VirtualClock());
    const chunks: Uint8Array[] = [];
    t.onData((c) => chunks.push(c));
    await t.connect('obd');
    (driver as unknown as { value: Set<(e: object) => void> }).value.forEach((l) => {
      l({ peripheral: 'outro', characteristic: 'fff1', value: [0x3e] });
      l({ peripheral: 'obd', characteristic: 'fff2', value: [0x3e] });
      l({ peripheral: 'obd', characteristic: 'fff1', value: [0x3e] });
    });
    expect(chunks).toHaveLength(1);
  });
});
