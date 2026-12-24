export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Progresso de 0 a 1 entre `a` e `b`. */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

export type Ease = (x: number) => number;

/** Curva Bézier cúbica igual à do CSS. */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const f = (p1: number, p2: number, s: number) => 3 * (1 - s) ** 2 * s * p1 + 3 * (1 - s) * s * s * p2 + s ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (f(x1, x2, m) < x) lo = m;
      else hi = m;
    }
    return f(y1, y2, (lo + hi) / 2);
  };
}

/** Entradas que chegam rápido e assentam. */
export const settle = bezier(0.16, 1, 0.3, 1);
/** Deslocamento de câmera: arranca, corre e freia. */
export const travel = bezier(0.76, 0, 0.18, 1);
/** Objeto pesado: demora a sair do lugar. */
export const heavy = bezier(0.7, 0, 0.12, 1);
/** Saída que acelera para fora do quadro. */
export const leave = bezier(0.7, 0, 0.84, 0);
export const smooth: Ease = (x) => x * x * (3 - 2 * x);

/** Atalho: progresso entre `a` e `b` já com a curva. */
export const ease = (t: number, a: number, b: number, f: Ease = travel) => f(span(t, a, b));
/** Sobe em `a`, desce em `b`. */
export const pulse = (t: number, a: number, b: number, rise = 0.25, fall = rise) =>
  smooth(span(t, a, a + rise)) * (1 - smooth(span(t, b - fall, b)));
