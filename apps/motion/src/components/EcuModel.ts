import * as THREE from 'three';
import { gold, graphite, matte, steel } from '../theme/materials';
import { mesh, slab } from './shapes';

/** Central eletrônica genérica: caixa de alumínio aletada com dois conectores. */
export function buildEcu() {
  const root = new THREE.Group();
  mesh(root, slab(4.4, 3.4, 0.75, 0.22, 0.07), steel({ color: 0x9a9da3, roughness: 0.38 }));
  for (let i = 0; i < 13; i++) mesh(root, slab(0.1, 2.5, 0.34, 0.04, 0.02), steel({ color: 0xb9bcc2, roughness: 0.3 }), [-1.5 + i * 0.25, 0.2, 0.48]);
  mesh(root, slab(4.9, 0.7, 0.18, 0.08, 0.03), graphite(), [0, -1.4, -0.3]);
  for (const s of [-1, 1]) {
    mesh(root, slab(1.75, 0.62, 0.62, 0.1, 0.03), matte({ color: 0x0e0e10 }), [s * 1.02, -1.85, 0]);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) mesh(root, new THREE.BoxGeometry(0.06, 0.3, 0.06), gold(), [s * 1.02 - 0.64 + i * 0.16, -2.2, -0.13 + r * 0.26]);
    for (const y of [-1.3, 1.3]) mesh(root, new THREE.CylinderGeometry(0.1, 0.1, 0.1, 6), graphite(), [s * 1.95, y, 0.4], [Math.PI / 2, 0, 0]);
  }
  return root;
}
