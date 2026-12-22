import * as THREE from 'three';

import { C, shellMaterial, solid } from './materials';
import { profile, roundedBox, surfaceGeometry, tube, type Surface } from './shapes';

/** Sedã médio, em metros. Frente em +x, teto em +y, lado direito (passageiro) em +z. */
export const WHEEL = { front: 1.36, rear: -1.29, y: 0.315, z: 0.77, radius: 0.315 } as const;

const top = profile([
  [-2.24, 0.66],
  [-2.16, 0.93],
  [-2.02, 1.04],
  [-1.6, 1.06],
  [-0.9, 1.0],
  [0, 0.97],
  [1, 0.965],
  [1.5, 0.9],
  [1.9, 0.79],
  [2.12, 0.67],
  [2.25, 0.5],
]);
const bottom = profile([
  [-2.24, 0.44],
  [-2.1, 0.3],
  [-1.6, 0.22],
  [1.6, 0.2],
  [2.05, 0.22],
  [2.25, 0.36],
]);
const half = profile([
  [-2.24, 0.6],
  [-2.12, 0.76],
  [-1.8, 0.85],
  [-1.1, 0.88],
  [0.9, 0.88],
  [1.6, 0.85],
  [1.95, 0.74],
  [2.15, 0.56],
  [2.25, 0.36],
]);
const roof = profile([
  [-1.78, 1.05],
  [-1.5, 1.14],
  [-1.0, 1.36],
  [-0.4, 1.46],
  [0.1, 1.44],
  [0.5, 1.29],
  [1.08, 0.965],
]);
const cabin = profile([
  [-1.78, 0.66],
  [-1.2, 0.78],
  [0.6, 0.79],
  [1.08, 0.7],
]);

const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/** Carroceria de baixo: `v` é o ângulo ao redor (0 = lado direito, 90° = capô). */
export const lower: Surface = (x, v) => {
  const t = top(x);
  const b = bottom(x);
  const mid = b + (t - b) * 0.5;
  const s = Math.sin(v);
  return new THREE.Vector3(
    x,
    mid + sq(s, 0.6) * (s > 0 ? t - mid : mid - b),
    half(x) * sq(Math.cos(v), 0.5),
  );
};

/** Cabine: `v` de -1 (esquerda) a 1 (direita), passando pelo teto em 0. */
export const upper: Surface = (x, v) => {
  const base = top(x) - 0.03;
  const h = Math.max(0.001, roof(x) - base);
  const a = (v * Math.PI) / 2;
  const y = Math.abs(Math.cos(a)) ** 0.72 * h;
  return new THREE.Vector3(x, base + y, cabin(x) * sq(Math.sin(a), 0.72) * (1 - 0.42 * y));
};

const deg = (d: number) => (d * Math.PI) / 180;

function along(f: Surface, path: readonly (readonly [number, number])[], lift = 1.003) {
  const pts: [number, number, number][] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [u0, v0] = path[i] as readonly [number, number];
    const [u1, v1] = path[i + 1] as readonly [number, number];
    for (let k = 0; k < 8; k++) {
      const p = f(u0 + ((u1 - u0) * k) / 8, v0 + ((v1 - v0) * k) / 8);
      pts.push([p.x, p.y, p.z * lift]);
    }
  }
  const [u, v] = path.at(-1) as readonly [number, number];
  const p = f(u, v);
  pts.push([p.x, p.y, p.z * lift]);
  return tube(pts, 0.0042, pts.length * 2);
}

export interface Body {
  root: THREE.Group;
  /** Lataria e linhas: somem quando a câmera entra no motor. */
  shells: THREE.ShaderMaterial[];
  lines: { material: THREE.MeshBasicMaterial; opacity: number }[];
  wheels: THREE.Group;
}

export function buildBody(): Body {
  const root = new THREE.Group();
  const arches = [new THREE.Vector2(WHEEL.front, WHEEL.y), new THREE.Vector2(WHEEL.rear, WHEEL.y)];
  const paint = shellMaterial(C.shell, 0.95, arches);
  const glassShell = shellMaterial(C.cold, 0.6);
  root.add(
    new THREE.Mesh(surfaceGeometry(lower, [-2.24, 2.25], [0, Math.PI * 2], 110, 72), paint),
    new THREE.Mesh(surfaceGeometry(upper, [-1.78, 1.08], [-1, 1], 80, 40), glassShell),
  );

  const lines: Body['lines'] = [];
  const lineMat = new THREE.MeshBasicMaterial({
    color: C.line,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const line = (g: THREE.BufferGeometry) => root.add(new THREE.Mesh(g, lineMat));

  for (const side of [1, -1]) {
    const lo: Surface = (x, d) => {
      const p = lower(x, deg(d));
      return p.setZ(p.z * side);
    };
    const up: Surface = (x, v) => upper(x, v * side);
    // Portas, vinco lateral e soleira.
    line(along(lo, [[0.86, 48], [0.8, 0], [0.62, -52]])); // prettier-ignore
    line(along(lo, [[-0.2, 48], [-0.22, -52]])); // prettier-ignore
    line(along(lo, [[-1.12, 48], [-1.0, 5], [-0.86, -30]])); // prettier-ignore
    line(along(lo, [[1.72, 14], [0.8, 17], [-1.2, 20], [-2.12, 22]])); // prettier-ignore
    line(along(lo, [[0.9, -52], [-0.86, -52]])); // prettier-ignore
    // Vidros laterais.
    line(along(up, [[0.86, 0.96], [0.48, 0.66], [0.1, 0.56], [-0.6, 0.56], [-1.05, 0.66], [-1.32, 0.95], [-0.6, 0.97], [0.86, 0.96]])); // prettier-ignore
    line(along(up, [[-0.18, 0.56], [-0.24, 0.97]])); // prettier-ignore
    // Capô.
    line(along(lo, [[1.02, 58], [1.6, 60], [2.02, 66]])); // prettier-ignore
    // Caixas de roda.
    for (const w of arches) {
      const pts: [number, number, number][] = [];
      for (let a = -12; a <= 192; a += 12) {
        const x = w.x + Math.cos(deg(a)) * 0.365;
        const y = w.y + Math.sin(deg(a)) * 0.365;
        const t = top(x);
        const b = bottom(x);
        const m = (t + b) / 2;
        const s = Math.min(1, Math.abs(y - m) / (y > m ? t - m : m - b)) ** (1 / 0.6);
        pts.push([x, y, side * half(x) * Math.sqrt(1 - s * s) ** 0.5]);
      }
      line(tube(pts, 0.006, 60));
    }
    // Faróis e lanternas.
    const lamp = (u: [number, number], v: [number, number], color: number) => {
      const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      lines.push({ material, opacity: 0.5 });
      root.add(new THREE.Mesh(surfaceGeometry(lo, u, v, 12, 8), material));
    };
    lamp([1.9, 2.13], [18, 34], 0xdfe6ff);
    lamp([-2.17, -2.02], [18, 38], C.fault);
    line(along(lo, [[1.72, 14], [1.8, 43], [2.13, 40], [2.15, 14], [1.72, 14]])); // prettier-ignore
  }
  // Para-brisa e vidro traseiro.
  line(along(upper, [[1.04, -0.8], [0.5, -0.5], [0.44, 0], [0.5, 0.5], [1.04, 0.8]])); // prettier-ignore
  line(along(upper, [[-1.62, -0.78], [-1.05, -0.5], [-1.0, 0], [-1.05, 0.5], [-1.62, 0.78]])); // prettier-ignore
  // Grade e para-choque.
  for (const [x, d] of [[2.17, 22], [2.24, 0], [2.18, -24]] as const) line(along(lower, [[x - 0.05, deg(d)], [x, deg(90 - (90 - d) * 0.4)], [x, deg(90 + (90 - d) * 0.4)], [x - 0.05, deg(180 - d)]])); // prettier-ignore

  // Bancos: só silhueta, para dar escala.
  const seat = shellMaterial(C.neutral, 0.5);
  for (const [x, z, w] of [
    [0.02, 0.36, 0.46],
    [0.02, -0.36, 0.46],
    [-0.85, 0, 1.2],
  ] as const) {
    // prettier-ignore
    const base = new THREE.Mesh(roundedBox(0.5, 0.16, w, 0.06), seat);
    base.position.set(x, 0.46, z);
    const back = new THREE.Mesh(roundedBox(0.13, 0.62, w * 0.94, 0.06), seat);
    back.position.set(x - 0.3, 0.76, z);
    back.rotation.z = 0.24;
    root.add(base, back);
  }

  lines.push({ material: lineMat, opacity: 0.5 });
  return { root, shells: [paint, glassShell, seat], lines, wheels: buildWheels() };
}

function buildWheels(): THREE.Group {
  const wheels = new THREE.Group();
  const tyre = solid(0x2a2f63, 0.1, 0.8);
  const rim = solid(C.metal, 0.9, 0.25);
  const disc = solid(C.neutral, 0.9, 0.3);
  const { radius: r } = WHEEL;
  const tyreGeo = new THREE.LatheGeometry(
    [
      [r - 0.1, -0.09],
      [r - 0.03, -0.102],
      [r - 0.004, -0.08],
      [r, -0.04],
      [r, 0.04],
      [r - 0.004, 0.08],
      [r - 0.03, 0.102],
      [r - 0.1, 0.09],
    ].map(([a = 0, b = 0]) => new THREE.Vector2(a, b)),
    48,
  ).rotateX(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(r - 0.105, 0.012, 8, 40);
  const spoke = roundedBox(r - 0.12, 0.034, 0.02, 0.01).translate((r - 0.12) / 2, 0, 0);
  for (const x of [WHEEL.front, WHEEL.rear]) {
    for (const side of [1, -1]) {
      const w = new THREE.Group();
      w.add(new THREE.Mesh(tyreGeo, tyre));
      const ring = new THREE.Mesh(rimGeo, rim);
      ring.position.z = side * 0.075;
      w.add(ring);
      for (let i = 0; i < 5; i++) {
        for (const off of [-0.13, 0.13]) {
          const s = new THREE.Mesh(spoke, rim);
          s.rotation.z = (i * Math.PI * 2) / 5 + off;
          s.position.z = side * 0.07;
          w.add(s);
        }
      }
      const d = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.02, 36).rotateX(Math.PI / 2),
        disc,
      );
      d.position.z = -side * 0.02;
      const caliper = new THREE.Mesh(roundedBox(0.06, 0.13, 0.05), solid(C.fault, 0.3, 0.5));
      caliper.position.set(-0.115, 0.02, -side * 0.02);
      w.add(d, caliper);
      w.position.set(x, WHEEL.y, side * WHEEL.z);
      wheels.add(w);
    }
  }
  return wheels;
}
