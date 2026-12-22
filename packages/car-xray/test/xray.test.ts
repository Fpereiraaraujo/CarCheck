import { describe, expect, it } from 'vitest';

import * as THREE from 'three';

import {
  BODY_TYPES,
  coverageOf,
  CYCLE,
  cylinderAngle,
  FIRING_ORDERS,
  hasPart,
  misfireCylinders,
  parseShape,
  PART_IDS,
  partsForDtc,
  pistonHeight,
  shownTurnsPerSecond,
  SIM_IDLE_RPM,
  SIM_REV_RPM,
  SIMULATIONS,
  startSimulation,
  stepSimulation,
  strokeOf,
  SYSTEM_IDS,
  SYSTEM_PARTS,
  systemOf,
  systemsForDtc,
  valveLift,
  type VehicleShape,
} from '../src';
import { BODIES } from '../web/bodies';
import { disposeTree } from '../web/kit';
import { buildMachine } from '../web/machine';
import { ENGINE_LOOPS } from '../web/engineLoops.generated';
import { loopWeights, muteFirings } from '../web/sound';

describe('código → peça', () => {
  it.each([
    ['P0303', 'cyl3'],
    ['p0420', 'catalyst'],
    ['P0135', 'o2Front'],
    ['P0141', 'o2Rear'],
    ['P0202', 'inj2'],
    ['P0118', 'coolantSensor'],
    ['P0101', 'mafSensor'],
    ['P0106', 'mapSensor'],
    ['P0480', 'fan'],
    ['P0299', 'turbo'],
    ['P0627', 'fuelPump'],
    ['P0562', 'battery'],
    ['P0217', 'radiator'],
    ['P0741', 'gearbox'],
    ['P2A00', 'o2Front'],
  ])('%s aponta primeiro para %s', (code, part) => {
    expect(partsForDtc(code)[0]).toBe(part);
  });

  it('não inventa lugar para código de montadora, de outro sistema ou inválido', () => {
    for (const code of ['P1326', 'P3000', 'B1620', 'C1201', 'U0100', 'P0401', 'P03', '']) {
      expect(partsForDtc(code)).toEqual([]);
    }
  });

  it('P0300 e bobina por letra mostram os quatro cilindros, sem escolher um', () => {
    expect(partsForDtc('P0300')).toHaveLength(4);
    expect(partsForDtc('P0351')).toHaveLength(4);
  });

  it('só devolve peças que existem', () => {
    for (let n = 0; n < 0x3000; n++) {
      const code = `P${n.toString(16).toUpperCase().padStart(4, '0')}`;
      for (const p of partsForDtc(code)) expect(PART_IDS).toContain(p);
    }
  });

  it('só apaga a queima do cilindro que a central nomeou', () => {
    expect(misfireCylinders(['P0304', 'P0302', 'P0302', 'P0420'])).toEqual([2, 4]);
    expect(misfireCylinders(['P0300'])).toEqual([]);
  });
});

describe('ciclo do motor', () => {
  it('queima na ordem 1-3-4-2, uma vez por ciclo cada', () => {
    const order = [0, 1, 2, 3].map((k) =>
      [1, 2, 3, 4].filter((n) => strokeOf(cylinderAngle(n, k * Math.PI + 0.1)) === 'POWER'),
    );
    expect(order).toEqual(FIRING_ORDERS[4].map((n) => [n]));
  });

  it('o pistão sobe e desce o curso real do motor', () => {
    expect((pistonHeight(0) - pistonHeight(Math.PI)) * 1000).toBeCloseTo(85.4, 1);
    // 1 e 4 andam juntos; 2 e 3, opostos.
    const h = (n: number) => pistonHeight(cylinderAngle(n, 0.7));
    expect(h(1)).toBeCloseTo(h(4));
    expect(h(2)).toBeCloseTo(h(3));
    expect(h(1)).not.toBeCloseTo(h(2));
  });

  it('as válvulas ficam fechadas na compressão e na queima', () => {
    for (let a = 0; a < CYCLE; a += 0.05) {
      const closed = strokeOf(a) === 'POWER' || strokeOf(a) === 'COMPRESSION';
      if (closed) expect(valveLift(a, 'INTAKE') + valveLift(a, 'EXHAUST')).toBe(0);
    }
  });

  it('motor desligado para; sem leitura usa a marcha ilustrativa', () => {
    expect(shownTurnsPerSecond(0)).toBe(0);
    expect(shownTurnsPerSecond(null)).toBeGreaterThan(0);
    expect(shownTurnsPerSecond(1200)).toBe(1);
  });
});

describe('som', () => {
  const anchors = ENGINE_LOOPS.map((l) => l.rpm);

  it('mistura só os dois trechos vizinhos, sem buraco de volume', () => {
    for (let rpm = 300; rpm < 7000; rpm += 37) {
      const w = loopWeights(rpm, anchors);
      expect(w.filter((v) => v > 1e-9).length).toBeLessThanOrEqual(2);
      expect(w.reduce((sum, v) => sum + v * v, 0)).toBeCloseTo(1, 5);
    }
    expect(loopWeights(anchors[2] ?? 0, anchors)[2]).toBeCloseTo(1, 5);
  });

  it('os trechos servem para 3 e 4 cilindros e têm ciclos inteiros', () => {
    for (const l of ENGINE_LOOPS) {
      expect(l.cycles % 3).toBe(0);
      expect(l.seconds).toBeCloseTo((l.cycles * 120) / l.rpm, 2);
    }
  });

  it.each([3, 4] as const)('com %i cilindros, só a vez do cilindro falhando abaixa', (count) => {
    const cycles = 6;
    const per = 100;
    const data = new Float32Array(cycles * 4 * per).fill(1);
    muteFirings(data, 0, data.length, cycles, [3], count);
    const turn = FIRING_ORDERS[count].indexOf(3);
    for (let n = 0; n < cycles * 4; n++) {
      if (n % count === turn) expect(data[n * per]).toBeLessThan(0.3);
      else expect(data[n * per]).toBe(1);
    }
  });

  it('sem falha a gravação fica intacta', () => {
    const data = new Float32Array(400).fill(0.5);
    muteFirings(data, 0, 400, 3, [], 4);
    expect(data.every((v) => v === 0.5)).toBe(true);
  });
});

describe('catálogo de sistemas', () => {
  it('cada peça está em um sistema, e só em um', () => {
    const all = SYSTEM_IDS.flatMap((s) => SYSTEM_PARTS[s]);
    expect([...all].sort()).toEqual([...PART_IDS].sort());
    for (const id of SYSTEM_IDS) for (const p of SYSTEM_PARTS[id]) expect(systemOf(p)).toBe(id);
  });

  it('um código pode tocar vários sistemas; um não mapeado, nenhum', () => {
    expect(systemsForDtc('P0171').length).toBeGreaterThan(1);
    expect(systemsForDtc('P1326')).toEqual([]);
  });

  it('freio, airbag e suspensão não são cobertos pela verificação do motor', () => {
    for (const p of ['abs', 'airbag', 'brakes', 'suspension', 'wheels'] as const)
      expect(coverageOf(p)).not.toBe('codes');
  });
});

const SHAPES: VehicleShape[] = BODY_TYPES.flatMap((body) =>
  ([3, 4] as const).flatMap((cylinders) =>
    [false, true].map((turbo) => ({ body, cylinders, turbo })),
  ),
);

describe('configurações do carro', () => {
  it.each(SHAPES)('$body, $cylinders cilindros, turbo $turbo: desenha todas as peças', (shape) => {
    const { parts } = buildMachine(shape, BODIES[shape.body]);
    expect([...parts.keys()].sort()).toEqual(PART_IDS.filter((p) => hasPart(shape, p)).sort());
    for (const { group } of parts.values()) {
      const box = new THREE.Box3().setFromObject(group);
      expect(Number.isFinite(box.min.length() + box.max.length())).toBe(true);
    }
  });

  it('formato guardado inválido volta ao padrão', () => {
    expect(parseShape({ body: 'tank', cylinders: 12, turbo: 'sim' })).toEqual({
      body: 'sedan',
      cylinders: 4,
      turbo: false,
    });
    expect(parseShape(null).body).toBe('sedan');
  });

  it('trocar o carro libera a memória do desenho anterior', () => {
    const { root } = buildMachine({ body: 'suv', cylinders: 4, turbo: true }, BODIES.suv);
    const pending = new Set<THREE.EventDispatcher<{ dispose: object }>>();
    root.traverse((o) => {
      const { geometry, material } = o as THREE.Mesh;
      for (const r of [geometry, ...[material].flat()]) if (r) pending.add(r);
    });
    expect(pending.size).toBeGreaterThan(50);
    for (const r of pending) r.addEventListener('dispose', () => pending.delete(r));
    disposeTree(root);
    expect(pending.size).toBe(0);
  });

  it('com três cilindros a ordem é 1-2-3, igualmente espaçada', () => {
    const order = [0, 1, 2].map((k) =>
      [1, 2, 3].filter((n) => {
        const a = cylinderAngle(n, (k * CYCLE) / 3 + 0.1, 3);
        return strokeOf(a) === 'POWER';
      }),
    );
    expect(order).toEqual(FIRING_ORDERS[3].map((n) => [n]));
  });
});

describe('simulação', () => {
  it.each(SIMULATIONS)('$id fica em valores plausíveis acelerando e soltando', (sim) => {
    let now = startSimulation(sim);
    let top = 0;
    for (let i = 0; i < 400; i++) {
      now = stepSimulation(sim, now, i >= 100 && i < 200);
      top = Math.max(top, now.rpm);
      for (const v of Object.values(now.values)) expect(Number.isFinite(v)).toBe(true);
      expect(now.values.FUEL_LEVEL).toBeGreaterThan(0);
    }
    expect(top).toBeGreaterThan(SIM_REV_RPM * 0.9);
    expect(top).toBeLessThan(SIM_REV_RPM * 1.1);
    expect(Math.abs(now.rpm - SIM_IDLE_RPM)).toBeLessThan(80);
    if (sim.code) expect(partsForDtc(sim.code).length).toBeGreaterThan(0);
  });
});
