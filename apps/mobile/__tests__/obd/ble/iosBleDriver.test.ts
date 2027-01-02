import { CancelToken, ObdSession, SERVICE_REQUESTS } from '@carcheck/obd-core';
import { Elm327Emulator, VirtualClock, findScenario } from '@carcheck/obd-sim';

import { BleTransport, SCAN_SECONDS } from '@/obd/ble/BleTransport';
import { createIosBleDriver } from '@/obd/ble/iosBleDriver';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync(path: string, encoding: 'utf8'): string };
const app = (expect.getState().testPath ?? '').replace(/__tests__[\\/]obd[\\/].+$/, '');
const guard = fs.readFileSync(`${app}modules/ble-serial/ios/CommandGuard.swift`, 'utf8');
const allowed = new Set([...guard.matchAll(/"([0-9A-Z]+)"/g)].map((m) => m[1]!));

const DEVICE = '6E400001-B5A3-F393-E0A9-E50E24DCCA9E';

/**
 * Módulo nativo do iPhone de mentira: mesma interface do `BleSerialModule.swift`, com a lista
 * lida do `CommandGuard.swift` e uma linha inteira por escrita, como a trava de verdade exige.
 */
class FakeNative {
  readonly written: string[] = [];
  readonly refused: string[] = [];
  readonly notifying: boolean[] = [];
  private readonly emulator = new Elm327Emulator(findScenario('falha-combustao'), () => 0);
  private readonly listeners = new Map<string, Set<(e: object) => void>>();
  constructor(private readonly clock: VirtualClock) {}

  emit(event: string, e: object) {
    for (const l of this.listeners.get(event) ?? []) l(e);
  }
  addListener(event: string, l: (e: object) => void) {
    const set = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, set.add(l));
    return { remove: () => set.delete(l) };
  }
  adapterState = async () => 'ON';
  startScan = async () => this.emit('onDiscover', { id: DEVICE, name: 'OBDII', rssi: -50 });
  stopScan = async () => undefined;
  connect = async () => undefined;
  disconnect = async () => undefined;
  // O CoreBluetooth devolve o UUID curto em maiúsculas.
  characteristics = async () => [
    { service: 'FFF0', characteristic: 'FFF1', properties: ['Notify'] },
    { service: 'FFF0', characteristic: 'FFF2', properties: ['Write', 'WriteWithoutResponse'] },
  ];
  setNotify = async (_s: string, _c: string, on: boolean) => void this.notifying.push(on);
  write = async (service: string, characteristic: string, bytes: number[]) => {
    expect([service, characteristic]).toEqual(['FFF0', 'FFF2']);
    const text = String.fromCharCode(...bytes);
    if (!text.endsWith('\r') || !allowed.has(text.slice(0, -1))) {
      this.refused.push(text);
      throw new Error('FORBIDDEN_COMMAND');
    }
    const line = text.slice(0, -1);
    this.written.push(line);
    const value = Array.from(this.emulator.handle(line).text, (ch) => ch.charCodeAt(0));
    this.clock.schedule(5, () =>
      this.emit('onValue', { peripheral: DEVICE, characteristic: 'FFF1', value }),
    );
  };
}

let mockNative: FakeNative | null = null;
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) => (name === 'CarcheckBleSerial' ? mockNative : null),
}));

function setup() {
  const clock = new VirtualClock();
  const native = new FakeNative(clock);
  mockNative = native;
  return { clock, native, transport: new BleTransport(createIosBleDriver()!, clock) };
}

describe('Bluetooth do iPhone', () => {
  it('sem o módulo nativo não há driver', () => {
    mockNative = null;
    expect(createIosBleDriver()).toBeNull();
  });

  it('verificação completa: a trava nativa aceita todos os comandos do app', async () => {
    const { clock, native, transport } = setup();
    const session = new ObdSession(transport, clock);
    const scanning = session.scan();
    await clock.advance(SCAN_SECONDS * 1000);
    await scanning;
    expect((await clock.drive(session.connect(DEVICE, new CancelToken()))).step).toBe('READY');
    const outcome = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    expect(outcome?.result.origin).toBe('REAL');
    expect(outcome?.result.dtcs.map((d) => d.code)).toContain('P0301');
    expect(native.written.length).toBeGreaterThan(5);
    expect(native.refused).toEqual([]);
    expect(native.written).not.toContain(Object.values(SERVICE_REQUESTS)[0]);
  });

  it('todo comando da lista cabe inteiro em uma escrita de 20 bytes', () => {
    expect(allowed.size).toBeGreaterThan(90);
    for (const line of allowed) expect(line.length + 1).toBeLessThanOrEqual(20);
  });

  it('comando fora da lista não chega ao scanner', async () => {
    const { native, transport } = setup();
    await transport.connect(DEVICE);
    await expect(
      transport.write(Uint8Array.from('ATMA\r', (c) => c.charCodeAt(0))),
    ).rejects.toMatchObject({ code: 'CONNECTION_LOST' });
    expect(native.written).toEqual([]);
  });

  it('queda avisa a sessão; desligar para a notificação', async () => {
    const { native, transport } = setup();
    const states: string[] = [];
    transport.onStateChange((s) => states.push(s));
    await transport.connect(DEVICE);
    native.emit('onDisconnect', { peripheral: DEVICE });
    await transport.connect(DEVICE);
    await transport.disconnect();
    expect(states).toEqual([
      'CONNECTING',
      'CONNECTED',
      'DISCONNECTED',
      'CONNECTING',
      'CONNECTED',
      'DISCONNECTED',
    ]);
    expect(native.notifying).toEqual([true, true, false]);
  });
});
