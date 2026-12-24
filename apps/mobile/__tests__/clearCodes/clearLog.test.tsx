import { CancelToken, ObdSession, type DiagnosticResult } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';

import {
  clearBefore,
  getClears,
  parseClearLog,
  recordClear,
  returnedCodes,
} from '@/dtcClear/clearLog';
import { clearableCodes } from '@/features/clearCodes/ClearCodesScreen';
import { buildPurchaseReport } from '@/features/purchase/purchaseReport';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

async function resultOf(id: string): Promise<DiagnosticResult> {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

describe('registro de apagar códigos (ADR 0011)', () => {
  it('guarda, não duplica o mesmo horário e lê sem confiar', () => {
    recordClear({ at: 10, codes: ['P0301'], origin: 'REAL', carId: 'car-1' });
    recordClear({ at: 10, codes: ['P0301'], origin: 'REAL', carId: 'car-1' });
    recordClear({ at: 20, codes: [], origin: 'SIMULATED', carId: null });
    expect(getClears().map((r) => r.at)).toEqual([20, 10]);
    expect(
      parseClearLog('[{"at":1,"codes":["P0301","x"],"origin":"REAL"},{"at":"y"},{"at":2}]'),
    ).toEqual([{ at: 1, codes: ['P0301'], origin: 'REAL', carId: null }]);
    expect(parseClearLog('lixo')).toEqual([]);
  });

  it('foto da falha guardada volta igual; valor estranho sai, nunca vira zero', () => {
    const json = JSON.stringify([
      {
        at: 1,
        codes: ['P0301'],
        origin: 'REAL',
        freeze: { dtc: 'P0301', values: { COOLANT_TEMP: 92, ENGINE_RPM: 'x', OUTRO: 1 } },
      },
      { at: 2, codes: [], origin: 'REAL', freeze: { dtc: '<b>', values: {} } },
    ]);
    const [second, first] = parseClearLog(json);
    expect(first?.freeze).toEqual({ dtc: 'P0301', values: { COOLANT_TEMP: 92 } });
    expect(second?.freeze).toBeUndefined();
  });

  it('explica a verificação feita até 6 h depois de apagar', () => {
    const records = [{ at: 1_000, codes: [], origin: 'REAL' as const, carId: 'carro' }];
    const check = (startedAt: number) => ({ startedAt, origin: 'REAL' as const });
    expect(clearBefore(records, check(2_000))?.at).toBe(1_000);
    expect(clearBefore(records, check(500))).toBeNull();
    expect(clearBefore(records, check(1_000 + 7 * 3600_000))).toBeNull();
    // Outro carro ou demonstração não explicam esta verificação.
    expect(clearBefore(records, { ...check(2_000), carId: 'outro' })).toBeNull();
    expect(clearBefore(records, { ...check(2_000), origin: 'SIMULATED' })).toBeNull();
  });
});

describe('código que voltou depois de apagado', () => {
  const clear = (at: number, extra: object = {}) => ({
    at,
    codes: ['P0301', 'P0420'],
    origin: 'REAL' as const,
    carId: 'carro',
    ...extra,
  });
  const check = {
    startedAt: 100,
    origin: 'REAL' as const,
    carId: 'carro',
    dtcs: [
      { code: 'P0301', states: ['STORED', 'PERMANENT'] },
      { code: 'P0420', states: ['PERMANENT'] },
      { code: 'P0171', states: ['PENDING'] },
    ],
  };

  it('conta as vezes e ignora permanente, código novo e apagar posterior', () => {
    expect(returnedCodes([clear(50), clear(10), clear(200)], check)).toEqual([
      { code: 'P0301', times: 2, lastClearedAt: 50 },
    ]);
  });

  it('outro carro, sem carro ou demonstração não contam', () => {
    const records = [
      clear(50, { carId: 'outro' }),
      clear(50, { carId: null }),
      clear(50, { origin: 'SIMULATED' }),
    ];
    expect(returnedCodes(records, check)).toEqual([]);
  });
});

describe('o que dá para apagar', () => {
  it('guardados e pendentes; permanentes ficam de fora', async () => {
    const result = await resultOf('apagar-codigos');
    const { clearable, milOn } = clearableCodes(result);
    expect(clearable.map((d) => d.code).sort()).toEqual(['P0171', 'P0301']);
    expect(milOn).toBe(true);
  });
});

describe('laudo de compra', () => {
  it('apagar durante a avaliação vira alerta sério', async () => {
    const result = await resultOf('sem-falhas');
    const car = { make: 'Kia', model: 'Cerato', year: 2011, odometerKm: null };
    const plain = buildPurchaseReport(result, car, {}, null);
    const cleared = buildPurchaseReport(result, car, {}, null, [{ at: result.startedAt - 1 }]);
    expect(cleared.serious).toBe(plain.serious + 1);
    expect(cleared.findings[0]).toMatchObject({ tone: 'serious', source: 'SCANNER' });
    expect(cleared.findings[0]?.text).toMatch(/apagados com este celular/);
  });
});
