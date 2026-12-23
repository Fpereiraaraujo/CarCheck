import * as THREE from 'three';

export type Point2 = readonly [number, number];

/** Curva suave (Hermite) que passa pelos pontos, sem ondular além deles. */
export function profile(points: readonly Point2[]): (x: number) => number {
  const p = [...points].sort((a, b) => a[0] - b[0]);
  const slope = p.map((_, i) => {
    const a = p[i - 1];
    const b = p[i];
    const c = p[i + 1];
    if (!a || !b || !c) return 0;
    const l = (b[1] - a[1]) / (b[0] - a[0]);
    const r = (c[1] - b[1]) / (c[0] - b[0]);
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  });
  return (x) => {
    const first = p[0] as Point2;
    const last = p.at(-1) as Point2;
    if (x <= first[0]) return first[1];
    if (x >= last[0]) return last[1];
    const i = p.findIndex((q) => q[0] > x) - 1;
    const a = p[i] as Point2;
    const b = p[i + 1] as Point2;
    const h = b[0] - a[0];
    const t = (x - a[0]) / h;
    const m0 = (slope[i] ?? 0) * h;
    const m1 = (slope[i + 1] ?? 0) * h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * a[1] +
      (t3 - 2 * t2 + t) * m0 +
      (3 * t2 - 2 * t3) * b[1] +
      (t3 - t2) * m1
    );
  };
}

export type Surface = (u: number, v: number) => THREE.Vector3;

export function surfaceGeometry(
  f: Surface,
  [u0, u1]: Point2,
  [v0, v1]: Point2,
  nu: number,
  nv: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const p = f(u0 + ((u1 - u0) * i) / nu, v0 + ((v1 - v0) * j) / nv);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
      if (i < nu && j < nv) {
        const a = i * (nv + 1) + j;
        index.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function tube(
  points: readonly (readonly [number, number, number])[],
  radius: number,
  segments = 48,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'catmullrom',
    0.4,
  );
  return new THREE.TubeGeometry(curve, segments, radius, 10, false);
}

/** Caixa com cantos arredondados, centrada na origem. */
export function roundedBox(w: number, h: number, d: number, r = 0.012): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = w / 2 - r;
  const y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2, false);
  s.absarc(-x, y, r, Math.PI / 2, Math.PI, false);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5, false);
  s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2, false);
  const bevel = Math.min(r, d / 4) * 0.7;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}
