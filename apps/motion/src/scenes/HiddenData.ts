import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { buildSwarm } from '../components/DataSwarm';
import { buildEcu } from '../components/EcuModel';
import { mesh } from '../components/shapes';
import { GRID } from '../motion/camera';
import { rand, stagger, track } from '../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, travel } from '../motion/easing';
import { spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { Type } from '../motion/typography';
import { backdrop, Rig } from '../theme/lighting';
import { flat } from '../theme/materials';
import type { Ctx } from './context';

/** Cena 4: a central no meio de um enxame de dados que ninguém lê; no fim tudo é puxado para um ponto. */
export function hiddenData({ envs, portal }: Ctx, next: () => FilmScene): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.dark;
  scene.add(backdrop(0x26272b, 0x08080a, 0.52));
  const rig = new Rig(scene, { key: 2.8, dome: 0.9, at: [-4, 8, 7], reach: 7 });
  const ecu = buildEcu();
  scene.add(ecu);
  const swarm = buildSwarm(72, [flat(0x7c7e85), flat(0x5d5f66), flat(0x3f4147), flat(0x6b6d74), flat(0x4b4d54)]);
  scene.add(swarm.root);

  const w1 = [0, 1, 2].map((i) => new Type('INFORMAÇÕES', { cut: 'CB', size: 2.2, material: flat([0xf4f4f2, 0x65676d, 0x37383d][i]!) }));
  const w2 = new Type('QUE VOCÊ', { cut: 'XT', size: 1, tracking: 0.05, material: flat(0xf4f4f2) });
  const w3 = new Type('NEM', { cut: 'XB', size: 1.5, material: flat(0xf4f4f2), align: 'left' });
  const w4 = new Type('IMAGINA.', { cut: 'XB', size: 1.5, material: flat(0xf4f4f2) });
  w4.fit(7.4);
  scene.add(...w1, w2, w3, w4);
  const iris = mesh(scene, new THREE.CircleGeometry(1, 96), portal(), [0, 0, 0], [0, 0, 0], false);

  const T0 = CUT.hidden, tInf = at(6, 'informações'), tQue = at(6, 'que'), tNem = at(6, 'nem'), tIma = at(6, 'imagina'), END = CUT.scanner;
  const PULL = END - 0.72;

  return {
    scene, rig, bloom: 0.25,
    portal: (t) => (t > END - 0.36 ? next() : null),
    update(t) {
      const pull = ease(t, PULL, END - 0.1, leave);
      ecu.rotation.set(0.28 + Math.sin(t * 1.3) * 0.08, track(t, [[T0 - 0.6, -3.2], [T0 + 1.1, -0.55, settle], [PULL, 0.35, smooth], [END, 5, leave]]), 0.05);
      ecu.position.set(0, 0.55 + Math.sin(t * 1.8) * 0.1, 0);
      ecu.scale.setScalar(Math.max(0.001, 1.02 * (1 - pull)));

      swarm.items.forEach(({ o, seed }) => {
        const burst = spring(t - T0 + 0.55 - rand(seed, 1) * 0.35, 0.9, 0.8);
        const r = (3.9 + rand(seed, 2) * 6.4) * burst * (1 - pull);
        const a = rand(seed, 3) * Math.PI * 2 + (t - T0) * (0.22 + rand(seed, 4) * 0.5) * (seed % 2 ? 1 : -1) + pull * 4.2;
        const near = seed % 9 === 0 ? 0 : 1; // só uns poucos passam na frente da central, nunca na frente das palavras
        const h = (rand(seed, 5) - 0.5) * 17 * (1 - pull) * burst;
        const z = Math.sin(a) * r * 1.35 - 3.4 * (1 - pull) + (Math.sin(a) > 0 && Math.abs(h) < 7.5 ? -r * 1.1 * Math.sin(a) * near : 0);
        const behind = smooth(Math.min(1, Math.max(0, (Math.abs(h) - 1.2) / 1.2))) * (1 - pull);
        o.position.set(Math.cos(a) * r, h + Math.sin(t * 1.4 + seed) * 0.25, lerp(z, Math.min(z, -6), behind));
        o.rotation.set(Math.sin(t * 0.8 + seed) * 0.3, Math.cos(t * 0.7 + seed * 2) * 0.45, (rand(seed, 6) - 0.5) * 0.7 + pull * 3);
        o.scale.setScalar(Math.max(0.001, burst * (1 - pull * 0.85) * (0.8 + rand(seed, 7) * 0.5)));
      });

      // INFORMAÇÕES em três camadas que chegam atrasadas uma da outra.
      const out = ease(t, PULL - 0.02, END - 0.2, leave);
      w1.forEach((w, i) => {
        const k = spring(t - tInf + 0.1 - i * 0.075, 1.7, 0.62);
        const s = 8.5 / w.width;
        w.position.set(0, 4.55 + i * 0.0 - i * 1.05 * k * 0.42, -1.5 - i * 1.6);
        w.scale.set(s * (1 + i * 0.05), Math.max(0.0001, s * 1.62 * k * (1 - out)), 1);
        w.visible = k > 0.005 && out < 0.99;
      });
      w2.position.set(0, -2.85, 1);
      w2.setSpread(lerp(0.55, 0, ease(t, tQue - 0.08, tQue + 0.42, settle)));
      w2.each((c, n) => { const k = ease(t, tQue - 0.08 + stagger(c.i, n, 0.02, 'edges'), tQue + 0.25 + stagger(c.i, n, 0.02, 'edges'), settle); c.o.scale.set(1, Math.max(0.001, k * (1 - out)), 1); });
      w3.position.set(-3.7, -4.2, 1);
      w3.each((c, n) => { const k = ease(t, tNem - 0.08 + stagger(c.i, n, 0.05), tNem + 0.25 + stagger(c.i, n, 0.05), settle); c.o.position.x -= (1 - k) * 9; c.o.scale.set(k > 0 ? 1 : 0.001, k > 0 ? Math.max(0.001, 1 - out) : 0.001, 1); });
      w4.position.set(0, -5.55, 1);
      w4.each((c, n) => { const k = spring(t - tIma + 0.06 - stagger(c.i, n, 0.04), 2.2, 0.55); c.o.rotation.y = (1 - k) * 2.2; c.o.scale.set(k > 0.01 ? 1 : 0.001, k > 0.01 ? Math.max(0.001, 1 - out) : 0.001, 1); });

      const o = ease(t, END - 0.34, END + 0.03, travel);
      iris.visible = o > 0;
      iris.scale.setScalar(Math.max(0.001, o * 10.5));
      iris.position.set(0, 0, 0.6);
      return {
        pos: [track(t, [[T0 - 0.6, 0], [T0 + 0.8, -2.6, settle], [PULL, 2.2, smooth], [END, 0, travel]]), track(t, [[T0 - 0.6, 0], [T0 + 1, 1.2, settle], [PULL, -0.6, smooth], [END, 0, travel]]), track(t, [[T0 - 0.6, 11], [T0 + 0.7, GRID + 2, settle], [PULL, GRID - 1.2, smooth], [END, GRID, travel]])],
        look: [0, 0, 0],
        roll: track(t, [[T0 - 0.6, 0.9], [T0 + 0.9, 0.05, settle], [PULL, -0.04, smooth], [END, 0]]),
        lens: 0.5 * (1 - ease(t, PULL, END - 0.1, heavy)),
        focus: undefined,
      };
    },
  };
}
