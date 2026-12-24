import { travel, type Ease, span, lerp } from './easing';

/** Trilha de quadros-chave: `[tempo, valor, curva até aqui]`. */
export type Key = readonly [t: number, v: number, ease?: Ease];
export function track(t: number, keys: readonly Key[]): number {
  const first = keys[0]!;
  if (t <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (t < b[0]) return lerp(a[1], b[1], (b[2] ?? travel)(span(t, a[0], b[0])));
  }
  return keys.at(-1)![1];
}

/** Atraso de cada item numa entrada em cascata; `from` escolhe de onde ela nasce. */
export function stagger(i: number, n: number, each: number, from: 'start' | 'end' | 'center' | 'edges' = 'start'): number {
  const mid = (n - 1) / 2;
  if (from === 'end') return (n - 1 - i) * each;
  if (from === 'center') return Math.abs(i - mid) * each;
  if (from === 'edges') return (mid - Math.abs(i - mid)) * each;
  return i * each;
}

/** Número pseudoaleatório fixo para o item `i`: a mesma cena sai sempre igual. */
export function rand(i: number, salt = 0): number {
  const x = Math.sin(i * 127.1 + salt * 311.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
}
/** Sequência de baixa discrepância, para as amostras de cada quadro. */
export function halton(i: number, base: number): number {
  let f = 1;
  let r = 0;
  for (let n = i + 1; n > 0; n = Math.floor(n / base)) {
    f /= base;
    r += f * (n % base);
  }
  return r;
}
