import { seriesPaths, seriesRange } from '@/design-system/components';

describe('gráfico com eixo de tempo', () => {
  it('posição horizontal pelo horário real, não pela ordem', () => {
    const [part] = seriesPaths(
      [
        { at: 0, value: 10 },
        { at: 9000, value: 20 },
        { at: 10_000, value: 15 },
      ],
      0,
      10_000,
      112,
      100,
    );
    // Largura útil 100 (margem 6 de cada lado): 9 s caem em x = 96, não no meio.
    expect(part?.map((p) => Math.round(p.x))).toEqual([6, 96, 106]);
    expect(part?.[0]?.y).toBeCloseTo(94);
    expect(part?.[1]?.y).toBeCloseTo(6);
  });

  it('lacuna quebra a linha; sem valores não desenha nada', () => {
    const parts = seriesPaths(
      [
        { at: 0, value: 1 },
        { at: 1, value: null },
        { at: 2, value: 3 },
      ],
      0,
      2,
      100,
      50,
    );
    expect(parts).toHaveLength(2);
    expect(seriesRange([{ at: 0, value: null }])).toBeNull();
    expect(seriesPaths([{ at: 0, value: null }], 0, 1, 100, 50)).toEqual([]);
  });
});
