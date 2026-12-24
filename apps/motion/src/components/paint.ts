import * as THREE from 'three';
import type { BodySpec } from '../models/xray/web/bodies';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
type Q = CanvasRenderingContext2D;

/** Vidros, faróis, vincos e grade do sedã genérico, pintados nas duas cascas. */
export function carTextures(kind: 'lower' | 'upper', spec: BodySpec, tone: { body: string; line: string; lamp: string }) {
  const w = 2048;
  const h = 1024;
  const mk = (c: string) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const q = e.getContext('2d')!; q.fillStyle = c; q.fillRect(0, 0, w, h); return q; };
  // canal verde = aspereza, azul = metal
  const col = mk(tone.body), rough = mk('rgb(0,88,190)'), em = mk('#000');
  const f0 = kind === 'lower' ? spec.rear : spec.roof[0]![0];
  const f1 = kind === 'lower' ? spec.front : spec.roof.at(-1)![0];
  const X = (x: number) => ((x - f0) / (f1 - f0)) * w;
  const Y = (v: number) => (kind === 'lower' ? (1 - (((v % 360) + 360) % 360) / 360) * h : (1 - (v + 1) / 2) * h);
  const poly = (q: Q, pts: number[][], fill: string | null, line?: [string, number]) => {
    q.beginPath(); pts.forEach(([x, v], i) => (i ? q.lineTo(X(x!), Y(v!)) : q.moveTo(X(x!), Y(v!))));
    q.lineJoin = 'round';
    if (fill) { q.closePath(); q.fillStyle = fill; q.fill(); }
    if (line) { q.strokeStyle = line[0]; q.lineWidth = line[1]; q.stroke(); }
  };
  const shiny = 'rgb(0,10,0)';
  if (kind === 'upper') {
    const { window: G, windshield: ws, backGlass: bk } = spec;
    const gl = (p: number[][]) => { poly(col, p, '#050507', [tone.line, 5]); poly(rough, p, shiny); };
    for (const s of [1, -1]) {
      gl([[G.base - 0.06, 0.94 * s], [G.top - 0.02, 0.68 * s], [G.flat, 0.58 * s], [spec.pillar + 0.04, 0.57 * s], [spec.pillar, 0.965 * s]]);
      gl([[spec.pillar - 0.05, 0.57 * s], [G.rearFlat, 0.58 * s], [G.rearTop, 0.68 * s], [G.rearBase + 0.06, 0.945 * s], [spec.pillar - 0.09, 0.965 * s]]);
    }
    for (const b of [ws, bk!]) {
      const n = b.top + (b.base - b.top) * 0.1;
      const p: number[][] = [];
      for (let i = 0; i <= 16; i++) { const v = -1 + i / 8; p.push([lerp(b.top, n, v * v), v * 0.48]); }
      gl([[b.base, -0.76], ...p, [b.base, 0.76]]);
    }
  } else {
    col.fillStyle = '#0a0a0b'; col.fillRect(0, Y(312), w, Y(228) - Y(312));
    for (const m of [(d: number) => d, (d: number) => 180 - d]) {
      const ln = (p: number[][], c = tone.line, wd = 3) => poly(col, p.map(([x, d]) => [x!, m(d!)]), null, [c, wd]);
      const cut = (p: number[][]) => {
        for (let i = 0; i < p.length - 1; i++) {
          const [a, b] = [p[i]!, p[i + 1]!];
          if (a[1]! * b[1]! < 0) { const x = lerp(a[0]!, b[0]!, a[1]! / (a[1]! - b[1]!)); ln([a, [x, a[1]! > 0 ? 0.01 : -0.01]]); ln([[x, b[1]! > 0 ? 0.01 : -0.01], b]); } else ln([a, b]);
        }
      };
      cut([[0.86, 48], [0.8, 0], [0.62, -48]]); cut([[spec.pillar, 48], [spec.pillar - 0.02, -48]]); cut([[-1.12, 48], [-1.04, 5], [-0.92, -30]]);
      ln([[1.02, 58], [1.6, 60], [2.02, 66]]);
      ln([[0.62, 26], [0.44, 26]], '#111113', 9); ln([[-0.36, 26], [-0.54, 26]], '#111113', 9);
      const at = (p: number[][]) => p.map(([x, d]) => [x!, m(d!)]);
      const fr = at([[1.72, 16], [1.8, 41], [2.13, 38], [2.15, 14]]); poly(col, fr, '#0a0a0c'); poly(rough, fr, shiny);
      poly(em, at([[1.77, 34], [1.84, 39], [2.12, 35.5], [2.12, 32]]), tone.lamp); poly(em, at([[1.86, 24], [2.02, 24], [2.02, 19], [1.86, 19]]), tone.lamp);
      const tl = at([[-2.17, 18], [-2.17, 38], [-1.98, 38], [-2.0, 18]]); poly(col, tl, '#1a0608'); poly(rough, tl, shiny); poly(em, tl, '#5a0c14');
    }
    const grille = [[2.2, 12], [2.13, 26], [2.13, 154], [2.2, 168]]; poly(col, grille, '#070708'); poly(rough, grille, 'rgb(0,140,0)');
  }
  const T = (q: Q, srgb: boolean) => { const t = new THREE.CanvasTexture(q.canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mr = T(rough, false);
  return { map: T(col, true), roughnessMap: mr, metalnessMap: mr, emissiveMap: T(em, true) };
}
