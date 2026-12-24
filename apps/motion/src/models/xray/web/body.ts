import * as THREE from 'three';

import type { BodySpec } from './bodies';
import { C, shellMaterial } from './materials';
import { profile, roundedBox, surfaceGeometry, tube, type Surface } from './shapes';

const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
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
  lowerGeo: THREE.BufferGeometry;
  upperGeo: THREE.BufferGeometry;
  /** Lataria e linhas: somem quando a câmera entra no motor. */
  shells: THREE.ShaderMaterial[];
  lines: { material: THREE.MeshBasicMaterial; opacity: number }[];
}

export function buildBody(spec: BodySpec): Body {
  const { front, rear, wheel, window: glassAt, windshield, backGlass, bed } = spec;
  const top = profile(spec.top);
  const bottom = profile(spec.bottom);
  const half = profile(spec.half);
  const roof = profile(spec.roof);
  const cabin = profile(spec.cabin);
  const roofFrom = spec.roof[0]?.[0] ?? rear;
  const roofTo = spec.roof.at(-1)?.[0] ?? front;

  /** Carroceria de baixo: `v` é o ângulo ao redor (0 = lado direito, 90° = capô). */
  const lower: Surface = (x, v) => {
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
  const upper: Surface = (x, v) => {
    const base = top(x) - 0.03;
    const h = Math.max(0.001, roof(x) - base);
    const a = (v * Math.PI) / 2;
    const y = Math.abs(Math.cos(a)) ** 0.72 * h;
    return new THREE.Vector3(x, base + y, cabin(x) * sq(Math.sin(a), 0.72) * (1 - 0.42 * y));
  };

  const root = new THREE.Group();
  const lowerGeo = surfaceGeometry(lower, [rear, front], [0, Math.PI * 2], 220, 144);
  const upperGeo = surfaceGeometry(upper, [roofFrom, roofTo], [-1, 1], 140, 80);
  const arches = [new THREE.Vector2(wheel.front, wheel.y), new THREE.Vector2(wheel.rear, wheel.y)];
  const arch = wheel.radius + 0.05;
  const paint = shellMaterial(C.shell, 0.95, arches, arch);
  const glassShell = shellMaterial(C.cold, 0.6);
  root.add(
    new THREE.Mesh(lowerGeo, paint),
    new THREE.Mesh(upperGeo, glassShell),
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
    line(along(lo, [[spec.pillar, 48], [spec.pillar - 0.02, -52]])); // prettier-ignore
    if (spec.rearDoor !== null) {
      line(along(lo, [[spec.rearDoor, 48], [spec.rearDoor + 0.08, 5], [spec.rearDoor + 0.2, -30]])); // prettier-ignore
    }
    line(along(lo, [[front - 0.53, 14], [0.8, 17], [-1.2, 20], [rear + 0.12, 22]])); // prettier-ignore
    line(along(lo, [[0.9, -52], [wheel.rear + 0.43, -52]])); // prettier-ignore
    // Vidros laterais.
    line(along(up, [[glassAt.base, 0.96], [glassAt.top, 0.66], [glassAt.flat, 0.56], [glassAt.rearFlat, 0.56], [glassAt.rearTop, 0.66], [glassAt.rearBase, 0.95], [glassAt.rearFlat, 0.97], [glassAt.base, 0.96]])); // prettier-ignore
    if (spec.rearDoor !== null) line(along(up, [[spec.pillar + 0.02, 0.56], [spec.pillar - 0.04, 0.97]])); // prettier-ignore
    // Capô.
    line(along(lo, [[1.02, 58], [1.6, 60], [front - 0.23, 66]])); // prettier-ignore
    // Caixas de roda.
    for (const w of arches) {
      const pts: [number, number, number][] = [];
      for (let a = -12; a <= 192; a += 12) {
        const x = w.x + Math.cos(deg(a)) * arch;
        const y = w.y + Math.sin(deg(a)) * arch;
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
    lamp([front - 0.35, front - 0.12], [18, 34], 0xdfe6ff);
    lamp([rear + 0.07, rear + 0.22], [18, 38], C.fault);
    line(along(lo, [[front - 0.53, 14], [front - 0.45, 43], [front - 0.12, 40], [front - 0.1, 14], [front - 0.53, 14]])); // prettier-ignore
  }
  // Para-brisa e vidro traseiro.
  for (const g of [windshield, backGlass]) {
    if (!g) continue;
    const near = g.top + (g.base - g.top) * 0.1;
    line(along(upper, [[g.base, -0.79], [near, -0.5], [g.top, 0], [near, 0.5], [g.base, 0.79]])); // prettier-ignore
  }
  // Caçamba: borda e fundo, para não parecer um porta-malas fechado.
  if (bed) {
    for (const [y, w] of [[1.09, 0.72], [0.66, 0.68]] as const) line(tube([[bed.from, y, -w], [bed.from, y, w], [bed.to, y, w], [bed.to, y, -w], [bed.from, y, -w]].map(([a = 0, b = 0, c = 0]) => [a, b, c] as const).flatMap((p, i, all) => { const q = all[i + 1]; return q ? [0, 0.04, 0.5, 0.96].map((t) => [p[0] + (q[0] - p[0]) * t, p[1], p[2] + (q[2] - p[2]) * t] as const) : [p]; }), 0.005, 90)); // prettier-ignore
    const floor = new THREE.Mesh(roundedBox(bed.from - bed.to, 0.02, 1.36, 0.008), paint);
    floor.position.set((bed.from + bed.to) / 2, 0.65, 0);
    root.add(floor);
  }
  // Grade e para-choque.
  for (const [x, d] of [[front - 0.08, 22], [front - 0.01, 0], [front - 0.07, -24]] as const) line(along(lower, [[x - 0.05, deg(d)], [x, deg(90 - (90 - d) * 0.4)], [x, deg(90 + (90 - d) * 0.4)], [x - 0.05, deg(180 - d)]])); // prettier-ignore

  // Bancos: só silhueta, para dar escala.
  const seat = shellMaterial(C.neutral, 0.5);
  for (const [x, z, w] of [
    [0.02, 0.36, 0.46],
    [0.02, -0.36, 0.46],
    ...(spec.rearSeat ? [[-0.85, 0, 1.2] as const] : []),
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
  return { root, lowerGeo, upperGeo, shells: [paint, glassShell, seat], lines };
}
