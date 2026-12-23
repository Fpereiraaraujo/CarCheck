import * as THREE from 'three';
import { chrome, glass, gloss, graphite, matte, steel } from '../theme/materials';
import { mesh, slab } from './shapes';

/** Volante genérico, raio 1, voltado para +z, em camadas que se separam. */
export function buildSteeringWheel() {
  const root = new THREE.Group();
  const layer = (z: number) => { const g = new THREE.Group(); g.userData.z = z; root.add(g); return g; };
  const leather = matte({ color: 0x141416, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.45 });
  const dark = graphite({ roughness: 0.3 });
  const silver = steel({ roughness: 0.2, color: 0xd5d8dc });

  const rim = layer(0);
  mesh(rim, new THREE.TorusGeometry(1, 0.098, 36, 180), leather);
  // Empunhaduras mais grossas e costura.
  for (const a of [0.12, Math.PI - 0.62]) mesh(rim, new THREE.TorusGeometry(1.004, 0.108, 32, 60, 0.5), leather, [0, 0, 0], [0, 0, a]);
  const stitch = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0055, 0.022, 4, 8), silver, 120);
  const o = new THREE.Object3D();
  for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2; o.position.set(Math.cos(a) * 0.905, Math.sin(a) * 0.905, 0.045); o.rotation.set(0, 0, a + Math.PI / 2 + 0.5); o.updateMatrix(); stitch.setMatrixAt(i, o.matrix); }
  rim.add(stitch);
  // Marca de 12 horas.
  mesh(rim, new THREE.TorusGeometry(1, 0.1, 24, 12, 0.07), silver, [0, 0, 0], [0, 0, Math.PI / 2 - 0.035]);

  const inlay = layer(0.42);
  mesh(inlay, new THREE.TorusGeometry(0.885, 0.014, 16, 180), chrome());

  const spokes = layer(-0.35);
  const blade = (a: number, w0: number, w1: number) => {
    const s = new THREE.Shape();
    s.moveTo(0.2, -w0 / 2); s.quadraticCurveTo(0.55, -w1 / 2 - 0.01, 0.92, -w1 / 2 - 0.05); s.lineTo(0.92, w1 / 2 + 0.05); s.quadraticCurveTo(0.55, w1 / 2 + 0.01, 0.2, w0 / 2); s.closePath();
    const hole = new THREE.Path(); hole.moveTo(0.52, -w1 / 5); hole.lineTo(0.84, -w1 / 4); hole.lineTo(0.84, w1 / 4); hole.lineTo(0.52, w1 / 5); hole.closePath(); s.holes.push(hole);
    mesh(spokes, new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 4 }), silver, [0, 0, -0.045], [0, 0, a]);
  };
  blade(0.02, 0.3, 0.17); blade(Math.PI - 0.02, 0.3, 0.17); blade(-Math.PI / 2, 0.34, 0.15);
  mesh(spokes, new THREE.CylinderGeometry(0.33, 0.37, 0.07, 64), dark, [0, 0, -0.03], [Math.PI / 2, 0, 0]);

  const shaft = layer(-1.15);
  mesh(shaft, new THREE.CylinderGeometry(0.15, 0.15, 0.5, 48), silver, [0, 0, -0.28], [Math.PI / 2, 0, 0]);
  mesh(shaft, new THREE.TorusGeometry(0.3, 0.03, 20, 90), dark, [0, 0, -0.1]);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; mesh(shaft, new THREE.BoxGeometry(0.02, 0.012, 0.3), dark, [Math.cos(a) * 0.152, Math.sin(a) * 0.152, -0.2], [0, 0, a]); }

  const pads = layer(0.22);
  for (const s of [-1, 1]) {
    mesh(pads, slab(0.27, 0.2, 0.05, 0.05, 0.012), gloss(), [s * 0.52, 0.0, 0.035]);
    for (const [x, y] of [[-0.06, 0.045], [0.06, 0.045], [-0.06, -0.045], [0.06, -0.045]] as const) mesh(pads, slab(0.1, 0.07, 0.03, 0.02, 0.006), matte({ color: 0x2b2c30 }), [s * 0.52 + x, y, 0.065]);
  }

  const hub = layer(0.85);
  const dish = new THREE.LatheGeometry([[0, 0.14], [0.14, 0.135], [0.25, 0.11], [0.315, 0.06], [0.33, 0], [0.3, -0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 72);
  mesh(hub, dish, matte({ color: 0x1b1c1f, roughness: 0.5, clearcoat: 0.3 }), [0, 0, 0], [Math.PI / 2, 0, 0]);
  const badge = layer(1.35);
  mesh(badge, new THREE.TorusGeometry(0.115, 0.012, 20, 80), chrome(), [0, 0, 0.148]);
  mesh(badge, new THREE.CylinderGeometry(0.108, 0.108, 0.02, 64), gloss(), [0, 0, 0.138], [Math.PI / 2, 0, 0]);

  return {
    root, rim, inlay, spokes, shaft, pads, hub, badge,
    /** 0 = montado, 1 = camadas separadas ao longo do eixo. */
    open(k: number) { for (const g of root.children) g.position.z = (g.userData.z as number) * k; },
    glass: glass(),
  };
}
