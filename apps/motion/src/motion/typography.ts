import * as THREE from 'three';

import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import opentype from 'opentype.js';
import { clamp } from './easing';

/** X = expandida, N = normal, C = condensada; B = pesada, M = média, T = fina. Archivo (OFL). */
export type Cut = 'XB' | 'XM' | 'XT' | 'NB' | 'NM' | 'CB' | 'CT' | 'MI' | 'EX';
type Cmd = { type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number };
interface Face { unitsPerEm: number; charToGlyph(c: string): { advanceWidth: number; path: { commands: Cmd[] } } }

const faces = new Map<Cut, Face>();
export async function loadFaces(url: (f: string) => string) {
  const files: Record<Cut, string> = { XB: 'XB', XM: 'XM', XT: 'XT', NB: 'NB', NM: 'NM', CB: 'CB', CT: 'CT', MI: 'Michroma_400Regular', EX: 'Exo2_600SemiBold' };
  await Promise.all(Object.entries(files).map(async ([k, f]) => faces.set(k as Cut, opentype.parse(await (await fetch(url(`fontes/${f}.ttf`))).arrayBuffer()) as Face)));
}

export interface TypeOptions {
  cut: Cut;
  /** Segundo corte: `setWeight(0..1)` mistura os dois contornos, quadro a quadro. */
  to?: Cut;
  /** Altura do corpo (em). */
  size: number;
  tracking?: number;
  depth?: number;
  bevel?: number;
  material: THREE.Material;
  align?: 'left' | 'center' | 'right';
  shadow?: boolean;
}
export interface Char { o: THREE.Group; mesh: THREE.Mesh; x: number; w: number; i: number; c: string }

const cache = new Map<string, { geo: THREE.BufferGeometry | null; w: number }>();
function glyph(c: string, o: TypeOptions, k: number) {
  const step = o.to ? Math.round(clamp(k) * 40) / 40 : 0;
  const key = [c, o.cut, o.to, step, o.depth ?? 0, o.bevel ?? 0].join('|');
  const known = cache.get(key);
  if (known) return known;
  const A = faces.get(o.cut)!;
  const B = o.to ? faces.get(o.to)! : A;
  const a = A.charToGlyph(c);
  const b = B.charToGlyph(c);
  const mix = (u = 0, v = 0) => u / A.unitsPerEm + (v / B.unitsPerEm - u / A.unitsPerEm) * step;
  const p = new THREE.ShapePath();
  a.path.commands.forEach((m, i) => {
    const n = b.path.commands[i] ?? m;
    const x = mix(m.x, n.x);
    const y = mix(m.y, n.y);
    if (m.type === 'M') p.moveTo(x, y);
    else if (m.type === 'L') p.lineTo(x, y);
    else if (m.type === 'Q') p.quadraticCurveTo(mix(m.x1, n.x1), mix(m.y1, n.y1), x, y);
    else if (m.type === 'C') p.bezierCurveTo(mix(m.x1, n.x1), mix(m.y1, n.y1), mix(m.x2, n.x2), mix(m.y2, n.y2), x, y);
  });
  const w = mix(a.advanceWidth, b.advanceWidth);
  let geo: THREE.BufferGeometry | null = null;
  if (p.subPaths.length) {
    const shapes = p.toShapes();
    const d = (o.depth ?? 0) / o.size;
    const bv = (o.bevel ?? 0) / o.size;
    geo = d ? new THREE.ExtrudeGeometry(shapes, { depth: d, bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelOffset: -bv * 0.5, bevelSegments: 4, curveSegments: 10 }) : new THREE.ShapeGeometry(shapes, 12);
    geo.translate(-w / 2, -0.343, -d / 2); // pivô no meio da letra (metade da altura das maiúsculas)
  }
  const made = { geo, w };
  cache.set(key, made);
  return made;
}

/** Uma linha de texto em que cada letra é um objeto 3D com pivô próprio. */
export class Type extends THREE.Group {
  readonly chars: Char[] = [];
  width = 0;
  readonly cap: number;
  private k = 0;
  private spread = 0;
  private readonly planes: THREE.Plane[] = [];
  constructor(readonly text: string, readonly o: TypeOptions) {
    super();
    this.cap = o.size * 0.686;
    [...text].forEach((c, i) => {
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), o.material);
      mesh.scale.setScalar(o.size);
      mesh.castShadow = o.shadow ?? !!o.depth;
      mesh.receiveShadow = !!o.depth;
      g.add(mesh);
      this.add(g);
      this.chars.push({ o: g, mesh, x: 0, w: 0, i, c });
    });
    this.layout();
  }
  private layout() {
    const track = (this.o.tracking ?? 0) + this.spread;
    let x = 0;
    for (const c of this.chars) {
      const g = glyph(c.c, this.o, this.k);
      c.mesh.visible = !!g.geo;
      if (g.geo) c.mesh.geometry = g.geo;
      c.w = g.w * this.o.size;
      c.x = x + c.w / 2;
      x += c.w + track * this.o.size;
    }
    this.width = x - track * this.o.size;
    const off = this.o.align === 'left' ? 0 : this.o.align === 'right' ? this.width : this.width / 2;
    for (const c of this.chars) {
      c.x -= off;
      c.o.position.set(c.x, 0, 0);
    }
  }
  /** Mistura os dois cortes da letra (0 = `cut`, 1 = `to`). */
  setWeight(k: number) {
    if (Math.abs(k - this.k) < 0.002) return this;
    this.k = k;
    this.layout();
    return this;
  }
  /** Espaço extra entre letras, em corpos. */
  setSpread(s: number) {
    if (Math.abs(s - this.spread) < 1e-5) return this;
    this.spread = s;
    this.layout();
    return this;
  }
  /** Volta cada letra ao lugar antes de animar. */
  rest() {
    for (const c of this.chars) {
      c.o.position.set(c.x, 0, 0);
      c.o.rotation.set(0, 0, 0);
      c.o.scale.set(1, 1, 1);
      c.o.visible = true;
    }
    return this;
  }
  each(f: (c: Char, n: number) => void) {
    this.rest();
    this.chars.forEach((c) => f(c, this.chars.length));
    return this;
  }
  /** Corta o que está abaixo (ou acima) da linha local `y`: as letras nascem de trás de uma aresta. */
  mask(below: number | null, above: number | null = null) {
    this.updateWorldMatrix(true, false);
    this.planes.length = 0;
    const n = new THREE.Vector3(0, 1, 0).transformDirection(this.matrixWorld);
    if (below !== null) this.planes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(0, below, 0).applyMatrix4(this.matrixWorld)));
    if (above !== null) this.planes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().negate(), new THREE.Vector3(0, above, 0).applyMatrix4(this.matrixWorld)));
    this.o.material.clippingPlanes = this.planes;
    return this;
  }
  /** Escala para ocupar `w` unidades de largura. */
  fit(w: number) {
    this.scale.setScalar(w / this.width);
    return this;
  }
}

const labels = new Map<string, THREE.BufferGeometry>();
/** Texto curto como uma malha só (altura das maiúsculas = 1, centrado): serve para dezenas de rótulos soltos. */
export function labelGeometry(text: string, cut: Cut, depth = 0): THREE.BufferGeometry {
  const key = `${text}|${cut}|${depth}`;
  const known = labels.get(key);
  if (known) return known;
  const o: TypeOptions = { cut, size: 1, depth, bevel: depth ? 0.02 : 0, material: null as never };
  const list: THREE.BufferGeometry[] = [];
  let x = 0;
  for (const c of text) {
    const g = glyph(c, o, 0);
    if (g.geo) list.push(g.geo.clone().translate(x + g.w / 2, 0, 0));
    x += g.w;
  }
  const all = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  all.translate(-x / 2, 0, 0).scale(1 / 0.686, 1 / 0.686, 1 / 0.686);
  all.userData.width = x / 0.686;
  labels.set(key, all);
  return all;
}
