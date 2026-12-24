import * as THREE from 'three';
import { gloss, graphite, matte } from '../theme/materials';
import { card, mesh, slab } from './shapes';

/** Smartphone Android genérico, tela voltada para +z. Largura 3.5, altura 7.6. */
export const PHONE = { w: 3.5, h: 7.6, sw: 3.32, sh: 7.2 } as const;

export function buildPhone(first: THREE.Texture) {
  const root = new THREE.Group();
  mesh(root, slab(PHONE.w, PHONE.h, 0.36, 0.52, 0.07), graphite({ color: 0x55575c, roughness: 0.25, metalness: 1 }));
  mesh(root, slab(PHONE.w - 0.05, PHONE.h - 0.05, 0.05, 0.49, 0.02), gloss(), [0, 0, 0.165]);
  mesh(root, slab(PHONE.w - 0.06, PHONE.h - 0.06, 0.05, 0.48, 0.02), matte({ color: 0x232429 }), [0, 0, -0.165]);
  for (let i = 0; i < 2; i++) { mesh(root, new THREE.CylinderGeometry(0.36, 0.36, 0.1, 48), graphite(), [0.95, 2.95 - i * 0.95, -0.21], [Math.PI / 2, 0, 0]); mesh(root, new THREE.CylinderGeometry(0.28, 0.28, 0.12, 48), gloss(), [0.95, 2.95 - i * 0.95, -0.215], [Math.PI / 2, 0, 0]); }
  for (const [y, h] of [[1.3, 0.85], [0.35, 0.45]] as const) mesh(root, slab(0.05, h, 0.12, 0.02, 0.01), graphite({ metalness: 1 }), [PHONE.w / 2 + 0.01, y, 0]);
  const mat = new THREE.MeshBasicMaterial({ map: first });
  const screen = mesh(root, card(PHONE.sw, PHONE.sh, 0.42), mat, [0, 0, 0.196], [0, 0, 0], false);
  mesh(root, new THREE.CylinderGeometry(0.055, 0.055, 0.004, 32), gloss(), [0, PHONE.sh / 2 - 0.2, 0.199], [Math.PI / 2, 0, 0], false);
  return {
    root, screen,
    show(t: THREE.Texture) { if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; } },
    dim(k: number) { mat.color.setScalar(k); },
  };
}
export type Phone = ReturnType<typeof buildPhone>;
