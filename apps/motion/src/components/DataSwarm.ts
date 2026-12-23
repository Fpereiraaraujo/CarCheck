import * as THREE from 'three';
import { rand } from '../motion/choreography';
import { labelGeometry, type Cut } from '../motion/typography';
import { mesh, slab } from './shapes';

/** Leituras e códigos de exemplo. Nenhum vem de um carro real. */
const WORDS = ['P0301', '92 °C', '850 RPM', '14,1 V', '41 0C 0D 48', '7E8', 'P0301', '010C', '92 °C', '43 01 03 01', '0 km/h', '14,1 V', '41 05 84', '850 RPM', '0105', '18 %'];

export interface Datum { o: THREE.Object3D; seed: number }

/** Nuvem de códigos, números, gráficos e símbolos. */
export function buildSwarm(n: number, mats: THREE.Material[]): { root: THREE.Group; items: Datum[] } {
  const root = new THREE.Group();
  const items: Datum[] = [];
  for (let i = 0; i < n; i++) {
    const mat = mats[i % mats.length]!;
    const g = new THREE.Group();
    const kind = i % 6;
    if (kind === 4) for (let b = 0; b < 6; b++) { const h = 0.25 + rand(i, b) * 1.1; mesh(g, slab(0.16, h, 0.1, 0.03, 0.01, undefined, 1), mat, [b * 0.24 - 0.6, h / 2 - 0.6, 0], [0, 0, 0], false); }
    else if (kind === 5) {
      const pts = Array.from({ length: 9 }, (_, k) => new THREE.Vector3(k * 0.3 - 1.2, (rand(i, k) - 0.5) * 1.2, 0));
      mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.035, 8), mat, [0, 0, 0], [0, 0, 0], false);
      mesh(g, new THREE.TorusGeometry(0.12, 0.03, 10, 30), mat, pts[8]!.toArray() as [number, number, number], [0, 0, 0], false);
    } else {
      const cut: Cut = (['NB', 'XT', 'CB', 'XM'] as const)[kind]!;
      const geo = labelGeometry(WORDS[(i * 5 + (i >> 2)) % WORDS.length]!, cut, kind === 0 ? 0.12 : 0);
      const m = mesh(g, geo, mat, [0, 0, 0], [0, 0, 0], false);
      m.scale.setScalar(0.35 + rand(i, 9) * 0.75);
    }
    root.add(g);
    items.push({ o: g, seed: i });
  }
  return { root, items };
}
