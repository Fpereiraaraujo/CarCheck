import { describe, expect, it } from 'vitest';

import {
  CYCLE,
  cylinderAngle,
  FIRING_ORDER,
  misfireCylinders,
  PART_IDS,
  partsForDtc,
  pistonHeight,
  shownTurnsPerSecond,
  strokeOf,
  valveLift,
} from '../src';
import { engineSamples } from '../web/sound';

describe('código → peça', () => {
  it.each([
    ['P0303', 'cyl3'],
    ['p0420', 'catalyst'],
    ['P0135', 'o2Front'],
    ['P0141', 'o2Rear'],
    ['P0202', 'inj2'],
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
    expect(order).toEqual(FIRING_ORDER.map((n) => [n]));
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
  const rate = 8000;
  const length = 1200;
  const energy = (s: Float32Array, turn: number) =>
    s.slice(turn * 300, turn * 300 + 150).reduce((sum, v) => sum + v * v, 0);

  it('o cilindro sem queima deixa um buraco no ritmo e nada estoura', () => {
    const ok = engineSamples(length, rate, []);
    const bad = engineSamples(length, rate, [3]);
    const turn = FIRING_ORDER.indexOf(3);
    expect(energy(bad, turn)).toBeLessThan(energy(ok, turn) * 0.35);
    expect(energy(bad, 0)).toBeCloseTo(energy(ok, 0), 0);
    expect(Math.max(...ok.map(Math.abs))).toBeLessThan(1.6);
  });
});
