import { applyObservations } from '@/alerts/engine';
import { diagnosticObservations } from '@/alerts/rules/diagnostic';
import {
  chargingObservation,
  fuelObservation,
  levelWithHysteresis,
  overchargeObservation,
  temperatureObservation,
  type LiveRuleContext,
} from '@/alerts/rules/live';
import { maintenanceObservations, serviceObservations } from '@/alerts/rules/maintenance';
import { onDiagnosticResult, onLiveSnapshot, onMaintenance } from '@/alerts/runtime';
import { DEFAULT_SETTINGS } from '@/alerts/settings';
import { EMPTY_STATE, type AlertsState } from '@/alerts/types';
import type { MaintenanceData } from '@/maintenance/maintenance';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import type { Car, Garage } from '@/vehicle/vehicle';

import { noData, ok, result, snap, unsupported } from './helpers';

const ctx = (
  readings: LiveRuleContext['readings'],
  at: number,
  state: AlertsState = EMPTY_STATE,
  extra: Partial<LiveRuleContext> = {},
): LiveRuleContext => ({
  carId: 'car-1',
  origin: 'REAL',
  at,
  readings,
  settings: DEFAULT_SETTINGS,
  userRules: {},
  levelOf: (k) => state.episodes[k]?.level ?? 0,
  ...extra,
});

const car: Car = {
  id: 'car-1',
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: 'AUTOMATIC',
  fuel: 'GASOLINE',
  odometerKm: 104_500,
  odometerAt: Date.UTC(2026, 11, 18),
};
const garage: Garage = { cars: [car], activeId: 'car-1' };
const NOW = Date.UTC(2026, 11, 19, 12);

beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

describe('combustível', () => {
  it('abaixo do limite configurado vira alerta depois de leituras seguidas', () => {
    let s = EMPTY_STATE;
    const fresh = [];
    for (let i = 0; i < 6; i++) {
      const o = fuelObservation(ctx({ FUEL_LEVEL: ok(12) }, i * 2000, s))!;
      const r = applyObservations(s, [o], i * 2000);
      s = r.state;
      fresh.push(...r.fresh);
    }
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toMatchObject({ title: 'Combustível baixo', value: 12, severity: 'warning' });
  });

  it('oscilando perto do limite não abre e fecha sem parar (histerese)', () => {
    expect(levelWithHysteresis(14, [null, 15, 5], 0, 3, true)).toBe(2);
    expect(levelWithHysteresis(16, [null, 15, 5], 2, 3, true)).toBe(2); // precisa de 18
    expect(levelWithHysteresis(18, [null, 15, 5], 2, 3, true)).toBe(0);
  });

  it('sensor indisponível nunca vira tanque vazio', () => {
    expect(fuelObservation(ctx({ FUEL_LEVEL: unsupported() }, 0))?.level).toBeNull();
    expect(fuelObservation(ctx({ FUEL_LEVEL: noData() }, 0))?.level).toBeNull();
    expect(fuelObservation(ctx({}, 0))).toBeNull();
  });

  it('preferência desligada não gera nada', () => {
    expect(
      fuelObservation(
        ctx({ FUEL_LEVEL: ok(3) }, 0, EMPTY_STATE, {
          settings: { ...DEFAULT_SETTINGS, fuel: false },
        }),
      ),
    ).toBeNull();
  });

  it('a leitura da verificação (carro parado) vale sem esperar várias amostras', () => {
    const r = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [], { fuel: ok(4) }),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    );
    expect(r.fresh.map((a) => a.title)).toContain('Combustível muito baixo');
  });
});

describe('carga em excesso', () => {
  const run = (volts: number, rpm: number) => {
    let s = EMPTY_STATE;
    const fresh = [];
    for (let t = 0; t <= 60_000; t += 5000) {
      const o = overchargeObservation(
        ctx({ CONTROL_MODULE_VOLTAGE: ok(volts, 'volt'), ENGINE_RPM: ok(rpm, 'rpm') }, t, s),
      )!;
      const r = applyObservations(s, [o], t);
      s = r.state;
      fresh.push(...r.fresh);
    }
    return fresh.map((f) => f.title);
  };

  it('avisa uma vez acima de 15,5 V com o motor ligado', () => {
    expect(run(15.9, 1500)).toEqual(['Tensão alta demais com o motor ligado']);
  });

  it('carga normal, motor parado e sistema de 24 V não avisam', () => {
    expect(run(14.6, 1500)).toEqual([]);
    expect(run(15.9, 0)).toEqual([]);
    expect(run(27.8, 1500)).toEqual([]);
  });
});

describe('temperatura', () => {
  it('112 °C só depois de leituras seguidas por 20 s', () => {
    let s = EMPTY_STATE;
    const fresh = [];
    for (let t = 0; t <= 20_000; t += 5000) {
      const r = applyObservations(
        s,
        [temperatureObservation(ctx({ COOLANT_TEMP: ok(114, 'celsius') }, t, s))!],
        t,
      );
      s = r.state;
      fresh.push(...r.fresh);
      if (t < 20_000) expect(fresh).toHaveLength(0);
    }
    expect(fresh[0]).toMatchObject({ severity: 'critical', value: 114 });
    expect(fresh[0]?.note).toContain('referência genérica');
  });

  it('105 °C sem limite do usuário não alerta; com limite de 100 °C, atenção', () => {
    expect(temperatureObservation(ctx({ COOLANT_TEMP: ok(105, 'celsius') }, 0))?.level).toBe(0);
    expect(
      temperatureObservation(
        ctx({ COOLANT_TEMP: ok(105, 'celsius') }, 0, EMPTY_STATE, {
          userRules: { COOLANT_TEMP: { above: 100 } },
        }),
      )?.level,
    ).toBe(1);
  });

  it('leitura inválida ou desatualizada não muda nada', () => {
    expect(
      temperatureObservation(ctx({ COOLANT_TEMP: { status: 'INVALID', at: 1, origin: 'REAL' } }, 0))
        ?.level,
    ).toBeNull();
    expect(
      temperatureObservation(
        ctx(
          {
            COOLANT_TEMP: {
              status: 'STALE',
              lastValue: 120,
              unit: 'celsius',
              lastAt: 1,
              origin: 'REAL',
            },
          },
          0,
        ),
      )?.level,
    ).toBeNull();
  });
});

describe('sistema elétrico', () => {
  it('tensão baixa só conta com o motor funcionando', () => {
    expect(
      chargingObservation(
        ctx({ CONTROL_MODULE_VOLTAGE: ok(12.2, 'volt'), ENGINE_RPM: ok(800, 'rpm') }, 0),
      )?.level,
    ).toBe(1);
    expect(
      chargingObservation(
        ctx({ CONTROL_MODULE_VOLTAGE: ok(12.2, 'volt'), ENGINE_RPM: ok(0, 'rpm') }, 0),
      )?.level,
    ).toBeNull();
    expect(
      chargingObservation(
        ctx({ CONTROL_MODULE_VOLTAGE: ok(14.1, 'volt'), ENGINE_RPM: ok(800, 'rpm') }, 0),
      )?.level,
    ).toBe(0);
  });
});

describe('falhas OBD2', () => {
  const p0301 = { code: 'P0301', system: 'P' as const, states: ['STORED' as const], ecu: '7E8' };

  it('código novo vira alerta com descrição; o mesmo código depois não avisa de novo', () => {
    const first = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [p0301]),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    );
    const dtc = first.state.alerts.find((a) => a.ruleId === 'dtc.new')!;
    expect(dtc).toMatchObject({ code: 'P0301', route: '/falha/P0301', carId: 'car-1' });
    expect(dtc.body).toContain('Falha de combustão');
    expect(first.fresh.filter((a) => a.ruleId === 'dtc.new')).toHaveLength(1);
    const second = onDiagnosticResult(
      first.state,
      result('r2', [p0301], { at: 2000 }),
      garage,
      DEFAULT_SETTINGS,
      NOW + 1,
    );
    expect(second.fresh.filter((a) => a.ruleId === 'dtc.new')).toHaveLength(0);
  });

  it('pendente que vira confirmado avisa de novo', () => {
    const pending = { ...p0301, states: ['PENDING' as const] };
    const s = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [pending]),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    ).state;
    const r = onDiagnosticResult(s, result('r2', [p0301]), garage, DEFAULT_SETTINGS, NOW + 1);
    expect(r.fresh.filter((a) => a.ruleId === 'dtc.new')).toHaveLength(1);
  });

  it('sumiu numa leitura válida: "não apareceu mais", nunca "reparado"', () => {
    const s = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [p0301]),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    ).state;
    const r = onDiagnosticResult(s, result('r2', []), garage, DEFAULT_SETTINGS, NOW + 1);
    const dtc = r.state.alerts.find((a) => a.ruleId === 'dtc.new')!;
    expect(dtc.status).toBe('unconfirmed');
    expect(dtc.note).toContain('não confirma');
  });

  it('consulta inconclusiva não fecha o código (falha de comunicação ≠ sem códigos)', () => {
    const s = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [p0301]),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    ).state;
    const r = onDiagnosticResult(
      s,
      result('r2', [], { answered: false }),
      garage,
      DEFAULT_SETTINGS,
      NOW + 1,
    );
    expect(r.state.alerts.find((a) => a.ruleId === 'dtc.new')?.status).toBe('active');
  });

  it('a mesma verificação não é processada duas vezes (reabrir o app)', () => {
    const s = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [p0301]),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    ).state;
    const r = onDiagnosticResult(s, result('r1', [p0301]), garage, DEFAULT_SETTINGS, NOW + 1);
    expect(r.state).toBe(s);
  });

  it('dado simulado vai para a demonstração, nunca para o carro real', () => {
    const r = onDiagnosticResult(
      EMPTY_STATE,
      result('r1', [p0301], { origin: 'SIMULATED' }),
      garage,
      DEFAULT_SETTINGS,
      NOW,
    );
    expect(r.state.alerts.every((a) => a.carId === 'demo' && a.origin === 'SIMULATED')).toBe(true);
  });

  it('a central só observa: nenhum caminho de apagar ou escrever', () => {
    const obs = diagnosticObservations(result('r1', [p0301]), 'car-1', EMPTY_STATE, {
      diagnostic: true,
    });
    expect(JSON.stringify(obs)).not.toMatch(/apagar-codigos|clearTroubleCodes/);
  });
});

describe('manutenção', () => {
  const data = (
    last: MaintenanceData['cars'][string]['last'],
    intervals = {},
  ): MaintenanceData => ({
    cars: { 'car-1': { intervals, last } },
    logs: [],
  });

  it('próxima por km, atrasada por data e vence pelo que vier primeiro', () => {
    const obs = maintenanceObservations(
      garage,
      data({
        OIL: { at: Date.UTC(2026, 9, 1), km: 95_000 }, // vence 105.000 km: faltam 500
        BRAKE_FLUID: { at: Date.UTC(2024, 0, 1), km: null }, // venceu em 2026
      }),
      NOW,
      DEFAULT_SETTINGS,
    );
    const oil = obs.find((o) => o.key.endsWith(':OIL'))!;
    expect(oil.level).toBe(1);
    expect(oil.present?.body).toContain('Restam 500 km');
    const brake = obs.find((o) => o.key.endsWith(':BRAKE_FLUID'))!;
    expect(brake.level).toBe(2);
    expect(brake.present?.body).toContain('ultrapassado');
  });

  it('próxima por data com o aviso configurado (7 dias)', () => {
    const settings = { ...DEFAULT_SETTINGS, maintenanceDaysBefore: 7 };
    const last = { BATTERY: { at: Date.UTC(2024, 11, 24, 12), km: null } }; // vence 24/12/2026
    const o = maintenanceObservations(garage, data(last), NOW, settings).find((x) =>
      x.key.endsWith(':BATTERY'),
    );
    expect(o?.level).toBe(1);
    const far = maintenanceObservations(
      garage,
      data({ BATTERY: { at: Date.UTC(2025, 5, 1), km: null } }),
      NOW,
      settings,
    );
    expect(far.find((x) => x.key.endsWith(':BATTERY'))?.level).toBe(0);
  });

  it('sem última troca não estima nada; km velho é avisado', () => {
    const none = maintenanceObservations(garage, data({}), NOW, DEFAULT_SETTINGS);
    expect(none.every((o) => o.level === null)).toBe(true);
    const old: Garage = { ...garage, cars: [{ ...car, odometerAt: Date.UTC(2026, 6, 1) }] };
    const o = maintenanceObservations(
      old,
      data({ OIL: { at: Date.UTC(2026, 9, 1), km: 95_000 } }),
      NOW,
      DEFAULT_SETTINGS,
    );
    expect(o.find((x) => x.key.endsWith(':OIL'))?.present?.note).toContain('desatualizado');
  });

  it('manutenção realizada encerra o alerta e gera "registrada" uma vez', () => {
    const d = data({ OIL: { at: Date.UTC(2026, 9, 1), km: 95_000 } });
    let s = onMaintenance(EMPTY_STATE, garage, d, DEFAULT_SETTINGS, NOW).state;
    expect(s.alerts.find((a) => a.ruleId === 'maintenance.due')?.status).toBe('active');
    const done: MaintenanceData = {
      cars: { 'car-1': { intervals: {}, last: { OIL: { at: NOW, km: 104_500 } } } },
      logs: [{ id: 'l1', carId: 'car-1', items: ['OIL'], at: NOW, km: 104_500, note: '' }],
    };
    s = onMaintenance(s, garage, done, DEFAULT_SETTINGS, NOW + 1).state;
    expect(s.alerts.find((a) => a.ruleId === 'maintenance.due')?.status).toBe('resolved');
    expect(s.alerts.filter((a) => a.ruleId === 'maintenance.done')).toHaveLength(1);
    const again = onMaintenance(s, garage, done, DEFAULT_SETTINGS, NOW + 2).state;
    expect(again.alerts.filter((a) => a.ruleId === 'maintenance.done')).toHaveLength(1);
  });

  it('na primeira vez, serviços antigos não viram alerta', () => {
    const d: MaintenanceData = {
      cars: {},
      logs: [{ id: 'old', carId: 'car-1', items: ['OIL'], at: 1, km: null, note: '' }],
    };
    expect(serviceObservations(EMPTY_STATE, d, {}).observations).toEqual([]);
  });

  it('preferências desligadas não geram alerta', () => {
    const off = { ...DEFAULT_SETTINGS, maintenanceSoon: false, maintenanceOverdue: false };
    expect(
      maintenanceObservations(garage, data({ BRAKE_FLUID: { at: 1, km: null } }), NOW, off),
    ).toEqual([]);
  });

  it('carro removido: somem os alertas dele', () => {
    const s = onMaintenance(
      EMPTY_STATE,
      garage,
      data({ BRAKE_FLUID: { at: 1, km: null } }),
      DEFAULT_SETTINGS,
      NOW,
    ).state;
    expect(s.alerts.length).toBeGreaterThan(0);
    const after = onMaintenance(
      s,
      { cars: [], activeId: null },
      { cars: {}, logs: [] },
      DEFAULT_SETTINGS,
      NOW + 1,
    ).state;
    expect(after.alerts).toHaveLength(0);
  });
});

describe('troca de veículo', () => {
  it('o alerta fica com o carro ativo no momento da leitura', () => {
    const other: Garage = { cars: [car, { ...car, id: 'car-2' }], activeId: 'car-2' };
    let s = EMPTY_STATE;
    for (let t = 0; t <= 10_000; t += 2000)
      s = onLiveSnapshot(
        s,
        snap(t, { FUEL_LEVEL: ok(10) }),
        'REAL',
        other,
        DEFAULT_SETTINGS,
        t,
      ).state;
    expect(s.alerts[0]?.carId).toBe('car-2');
  });
});
