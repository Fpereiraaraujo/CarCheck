import * as THREE from 'three';
import { BRAND } from '../theme/colors';
import { gold, graphite, light, matte, steel } from '../theme/materials';
import { card, mesh, slab } from './shapes';

/**
 * Scanner CarCheck CONCEITUAL (direção de arte aprovada em 22/12), em centímetros, frente em +z, conector para cima.
 * Por dentro só o que todo adaptador OBD2 tem: placa, um chip, um rádio e os contatos. Nada além disso é prometido.
 */
export function buildProduct(decal: THREE.Texture) {
  const root = new THREE.Group();
  const shell = matte({ color: 0x1c1d22, roughness: 0.5, sheen: 0.4 });
  const satin = matte({ color: 0x0c0c0f, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.25 });
  const dark = matte({ color: 0x070708, roughness: 0.6 });
  const W = 5.2, H = 3.1, D = 2.6;
  const g = () => { const x = new THREE.Group(); root.add(x); return x; };

  const front = g();
  mesh(front, slab(W, H, D / 2 - 0.02, 0.72, 0.26, undefined, 8), shell, [0, 0, D / 4]);
  mesh(front, slab(W - 1, H - 0.95, 0.05, 0.36, 0.012), satin, [0, -0.02, D / 2 - 0.005]);
  const logo = mesh(front, card(3.5, 1.75, 0.01), new THREE.MeshBasicMaterial({ map: decal, transparent: true, color: 0xe9eaee }), [0, -0.02, D / 2 + 0.024], [0, 0, 0], false);
  const back = g();
  mesh(back, slab(W, H, D / 2 - 0.02, 0.72, 0.26, undefined, 8), shell, [0, 0, -D / 4]);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) mesh(back, slab(0.06, 1.1, 0.09, 0.02, 0.008), satin, [s * (W / 2 + 0.005), 0, -0.35 - k * 0.2]);

  // Aro de luz entre as duas metades: só aparece aberto.
  const board = g();
  mesh(board, slab(W - 0.9, H - 0.8, 0.12, 0.2, 0.01), matte({ color: 0x24262b, roughness: 0.42, clearcoat: 0.5 }));
  mesh(board, slab(1.15, 1.15, 0.16, 0.04, 0.015), matte({ color: 0x09090a, roughness: 0.4 }), [-0.7, 0.1, 0.14]);
  mesh(board, slab(0.95, 0.85, 0.18, 0.05, 0.02), steel(), [0.95, 0.25, 0.14]);
  const legs = new THREE.BoxGeometry(0.05, 0.12, 0.05);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) mesh(board, legs, gold(), [-1.12 + i * 0.105, 0.1 + s * 0.62, 0.09]);
  for (let i = 0; i < 6; i++) mesh(board, new THREE.BoxGeometry(0.05, 0.42, 0.02), gold(), [0.6 + i * 0.14, -0.62, 0.07]);
  for (const [x, y] of [[-1.8, 0.7], [-1.8, 0.35], [-1.8, 0], [-0.3, -0.85], [0, -0.85], [0.3, -0.85], [1.8, -0.2]] as const) mesh(board, slab(0.2, 0.12, 0.1, 0.01, 0.005), steel(), [x, y, 0.1]);

  const neck = g();
  const nz = H / 2 - 0.05;
  mesh(neck, slab(4.55, 2.12, 1.06, 0.42, 0.14, undefined, 6), shell, [0, nz + 0.5, 0], [-Math.PI / 2, 0, 0]);
  const leds = [BRAND.coral, BRAND.indigo].map((c, i) => {
    const m = light(c, 1.6);
    const x = i ? 1.18 : -1.18;
    mesh(neck, slab(1.24, 0.2, 0.03, 0.099, 0.004), dark, [x, nz + 0.42, 1.055]);
    mesh(neck, slab(1.12, 0.11, 0.03, 0.054, 0.004), m, [x, nz + 0.42, 1.072], [0, 0, 0], false);
    return { m, c };
  });

  const plug = g();
  const trap = <T extends THREE.Path>(p: T, k: number) => {
    const t = 3.95 / 2 - k, b = 3.45 / 2 - k, h = 0.85 - k, r = 0.2;
    p.moveTo(-t + r, h); p.lineTo(t - r, h); p.quadraticCurveTo(t, h, t - 0.06, h - r); p.lineTo(b + 0.03, -h + r); p.quadraticCurveTo(b, -h, b - r, -h); p.lineTo(-b + r, -h); p.quadraticCurveTo(-b, -h, -b - 0.03, -h + r); p.lineTo(-t + 0.06, h - r); p.quadraticCurveTo(-t, h, -t + r, h); p.closePath();
    return p;
  };
  const cap = trap(new THREE.Shape(), 0.03); cap.holes.push(trap(new THREE.Path(), 0.2));
  mesh(plug, new THREE.ExtrudeGeometry(cap, { depth: 1.34, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 10 }), satin, [0, nz + 1, 0], [-Math.PI / 2, 0, 0]);
  mesh(plug, new THREE.ExtrudeGeometry(trap(new THREE.Shape(), 0.1), { depth: 0.35, bevelEnabled: false }), dark, [0, nz + 1, 0], [-Math.PI / 2, 0, 0]);
  const pins = g();
  for (const z of [0.36, -0.36]) for (let i = 0; i < 8; i++) mesh(pins, slab(0.17, 0.98, 0.065, 0.02, 0.012, undefined, 2), gold(), [(i - 3.5) * 0.4, nz + 1.62, z]);
  void graphite;

  return {
    root, front, back, board, neck, plug, pins, logo,
    /** 0 = fechado, 1 = vista explodida: metades em z, pescoço, capa e contatos em y. */
    open(k: number) {
      front.position.z = 2.3 * k; back.position.z = -2.1 * k;
      neck.position.y = 1.15 * k; plug.position.y = 2.3 * k; pins.position.y = 1.75 * k;
      board.visible = k > 0.002;
    },
    glow(k: number) { for (const l of leds) l.m.color.set(l.c).multiplyScalar(0.15 + 2.2 * k); },
  };
}
export type Product = ReturnType<typeof buildProduct>;
