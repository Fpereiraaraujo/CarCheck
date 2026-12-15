import { CancelToken, CommandPolicy, ObdSession, TransportError } from '@carcheck/obd-core';
import { Elm327Emulator, VirtualClock, findScenario } from '@carcheck/obd-sim';

import { ClassicTransport } from '@/obd/classic/ClassicTransport';
import type { BondedDevice, ClassicAdapterState, ClassicDriver } from '@/obd/classic/types';
import { createRealTransport } from '@/obd/createObdService';
import { DualTransport } from '@/obd/DualTransport';
import { BleTransport } from '@/obd/ble/BleTransport';

/**
 * Módulo clássico falso: aparelhos pareados e uma porta serial que responde com o emulador
 * ELM327, em pedaços pequenos, como um RFCOMM de verdade.
 */
class FakeClassic implements ClassicDriver {
  constructor(private readonly clock: VirtualClock = new VirtualClock()) {}
  state: ClassicAdapterState = 'ON';
  permissions = true;
  failConnect = false;
  bonded: BondedDevice[] = [
    { address: 'AA:BB', name: 'Fone JBL' },
    { address: '00:1D:A5:68:98:8B', name: 'OBDII' },
    { address: 'CC:DD', name: '  ' },
  ];
  connectedTo: string | null = null;
  written: string[] = [];
  emulator = new Elm327Emulator(findScenario('falha-combustao'), () => 0);
  private data = new Set<(b: number[]) => void>();
  private disc = new Set<() => void>();
  private pending = '';

  requestPermissions = async () => this.permissions;
  adapterState = async () => this.state;
  bondedDevices = async () => this.bonded;
  connect = async (address: string) => {
    if (this.failConnect) throw new Error('falhou');
    this.connectedTo = address;
  };
  disconnect = async () => {
    this.connectedTo = null;
  };
  write = async (bytes: number[]) => {
    this.pending += String.fromCharCode(...bytes);
    let idx: number;
    while ((idx = this.pending.indexOf('\r')) >= 0) {
      const line = this.pending.slice(0, idx);
      this.pending = this.pending.slice(idx + 1);
      this.written.push(line);
      const reply = Array.from(this.emulator.handle(line).text, (ch) => ch.charCodeAt(0));
      this.clock.schedule(5, () => {
        for (let i = 0; i < reply.length; i += 7)
          for (const l of this.data) l(reply.slice(i, i + 7));
      });
    }
  };
  onData(l: (b: number[]) => void) {
    this.data.add(l);
    return () => this.data.delete(l);
  }
  onDisconnect(l: () => void) {
    this.disc.add(l);
    return () => this.disc.delete(l);
  }
  dropLink() {
    for (const l of this.disc) l();
  }
}

describe('ClassicTransport (Bluetooth clássico)', () => {
  it('lista só pareados com nome, scanners primeiro, com prefixo no id', async () => {
    const t = new ClassicTransport(new FakeClassic());
    expect(await t.scan()).toEqual([
      { id: 'classic:00:1D:A5:68:98:8B', name: 'OBDII' },
      { id: 'classic:AA:BB', name: 'Fone JBL' },
    ]);
    expect(t.origin).toBe('REAL');
  });

  it.each([
    ['OFF', 'BLUETOOTH_OFF'],
    ['UNAUTHORIZED', 'PERMISSION_DENIED'],
    ['UNSUPPORTED', 'TRANSPORT_UNAVAILABLE'],
  ] as const)('Bluetooth %s → %s', async (state, code) => {
    const driver = new FakeClassic();
    driver.state = state;
    await expect(new ClassicTransport(driver).scan()).rejects.toEqual(new TransportError(code));
  });

  it('permissão negada → PERMISSION_DENIED; falha ao abrir → ADAPTER_NOT_RESPONDING', async () => {
    const denied = new FakeClassic();
    denied.permissions = false;
    await expect(new ClassicTransport(denied).scan()).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    const broken = new FakeClassic();
    broken.failConnect = true;
    const t = new ClassicTransport(broken);
    const states: string[] = [];
    t.onStateChange((s) => states.push(s));
    await expect(t.connect('classic:AA:BB')).rejects.toMatchObject({
      code: 'ADAPTER_NOT_RESPONDING',
    });
    expect(states).toEqual(['CONNECTING', 'DISCONNECTED']);
  });

  it('sessão completa do núcleo: resultado REAL, só comandos permitidos', async () => {
    const clock = new VirtualClock();
    const driver = new FakeClassic(clock);
    const session = new ObdSession(new ClassicTransport(driver), clock);
    await clock.drive(session.scan());
    const state = await clock.drive(
      session.connect('classic:00:1D:A5:68:98:8B', new CancelToken()),
    );
    expect(state.step).toBe('READY');
    expect(driver.connectedTo).toBe('00:1D:A5:68:98:8B');
    const outcome = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
    expect(outcome?.result.origin).toBe('REAL');
    expect(outcome?.result.dtcs.map((d) => d.code)).toContain('P0301');
    expect(driver.written.every((l) => CommandPolicy.isAllowedLine(l))).toBe(true);
  });

  it('queda do link avisa DISCONNECTED e escrita depois falha', async () => {
    const driver = new FakeClassic();
    const t = new ClassicTransport(driver);
    const states: string[] = [];
    t.onStateChange((s) => states.push(s));
    await t.connect('classic:AA:BB');
    driver.dropLink();
    expect(states).toEqual(['CONNECTING', 'CONNECTED', 'DISCONNECTED']);
    await expect(t.write(new Uint8Array([0x41]))).rejects.toMatchObject({
      code: 'CONNECTION_LOST',
    });
  });
});

/** BLE mínimo para os testes do transporte combinado. */
function fakeBle(devices: { id: string; name: string }[], fail?: TransportError) {
  const data = new Set<(c: Uint8Array) => void>();
  const state = new Set<(s: 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED') => void>();
  const t = {
    origin: 'REAL' as const,
    connected: null as string | null,
    scan: async () => {
      if (fail) throw fail;
      return devices;
    },
    connect: async (id: string) => {
      t.connected = id;
      for (const l of state) l('CONNECTED');
    },
    write: async () => undefined,
    onData: (l: (c: Uint8Array) => void) => {
      data.add(l);
      return () => data.delete(l);
    },
    onStateChange: (l: (s: 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED') => void) => {
      state.add(l);
      return () => state.delete(l);
    },
    disconnect: async () => {
      t.connected = null;
      for (const l of state) l('DISCONNECTED');
    },
    push: (bytes: number[]) => {
      for (const l of data) l(Uint8Array.from(bytes));
    },
  };
  return t;
}

describe('DualTransport (BLE + clássico numa lista só)', () => {
  it('junta as listas, pareados primeiro', async () => {
    const dual = new DualTransport(
      fakeBle([{ id: 'ble-1', name: 'Vgate iCar' }]),
      new ClassicTransport(new FakeClassic()),
    );
    expect((await dual.scan()).map((d) => d.id)).toEqual([
      'classic:00:1D:A5:68:98:8B',
      'classic:AA:BB',
      'ble-1',
    ]);
  });

  it('se um lado falhar, mostra o outro; se os dois falharem, propaga o erro do BLE', async () => {
    const off = new FakeClassic();
    off.state = 'OFF';
    const ok = new DualTransport(
      fakeBle([{ id: 'ble-1', name: 'OBD' }]),
      new ClassicTransport(off),
    );
    expect(await ok.scan()).toEqual([{ id: 'ble-1', name: 'OBD' }]);
    const both = new DualTransport(
      fakeBle([], new TransportError('BLUETOOTH_OFF')),
      new ClassicTransport(off),
    );
    await expect(both.scan()).rejects.toMatchObject({ code: 'BLUETOOTH_OFF' });
  });

  it('conecta pelo transporte certo e só repassa dados dele', async () => {
    const ble = fakeBle([{ id: 'ble-1', name: 'OBD' }]);
    const classic = new FakeClassic();
    const dual = new DualTransport(ble, new ClassicTransport(classic));
    const got: number[][] = [];
    dual.onData((c) => got.push(Array.from(c)));
    await dual.connect('classic:AA:BB');
    expect(classic.connectedTo).toBe('AA:BB');
    expect(ble.connected).toBeNull();
    ble.push([1, 2]);
    expect(got).toEqual([]);
    await dual.connect('ble-1');
    expect(classic.connectedTo).toBeNull();
    ble.push([3]);
    expect(got).toEqual([[3]]);
  });
});

describe('createRealTransport', () => {
  const ble = () =>
    ({
      onValue: () => () => undefined,
      onDisconnect: () => () => undefined,
    }) as unknown as import('@/obd/ble/types').BleDriver;

  it('escolhe conforme os módulos nativos presentes', () => {
    expect(createRealTransport({ loadBleDriver: () => null })).toBeNull();
    expect(createRealTransport({ loadBleDriver: ble })).toBeInstanceOf(BleTransport);
    expect(
      createRealTransport({
        loadBleDriver: () => null,
        loadClassicDriver: () => new FakeClassic(),
      }),
    ).toBeInstanceOf(ClassicTransport);
    expect(
      createRealTransport({ loadBleDriver: ble, loadClassicDriver: () => new FakeClassic() }),
    ).toBeInstanceOf(DualTransport);
  });
});
