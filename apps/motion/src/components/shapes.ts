import * as THREE from 'three';

export function rrect<T extends THREE.Path>(p: T, w: number, h: number, r: number): T {
  const x = w / 2 - r;
  const y = h / 2 - r;
  p.absarc(x, y, r, 0, Math.PI / 2, false);
  p.absarc(-x, y, r, Math.PI / 2, Math.PI, false);
  p.absarc(-x, -y, r, Math.PI, Math.PI * 1.5, false);
  p.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2, false);
  p.closePath();
  return p;
}

/** Placa de cantos arredondados com chanfro, centrada, espessura em z. `hole` abre um furo. */
export function slab(w: number, h: number, d: number, r: number, bevel = 0.04, hole?: [number, number, number], seg = 5) {
  const s = rrect(new THREE.Shape(), w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel));
  if (hole) s.holes.push(rrect(new THREE.Path(), hole[0] + bevel * 2, hole[1] + bevel * 2, hole[2]));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 14 });
  g.translate(0, 0, -(d - bevel * 2) / 2);
  return g;
}

/** Retângulo arredondado plano com UV de 0 a 1. */
export function card(w: number, h: number, r: number) {
  const g = new THREE.ShapeGeometry(rrect(new THREE.Shape(), w, h, r), 14);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

export function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...at);
  m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
