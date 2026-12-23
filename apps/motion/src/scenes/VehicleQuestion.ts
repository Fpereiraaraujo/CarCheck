import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { buildVehicle, FLOOR_Y } from '../components/VehicleModel';
import { GRID } from '../motion/camera';
import { stagger, track } from '../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, span, travel } from '../motion/easing';
import { spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { Type } from '../motion/typography';
import { backdrop, Rig, shadowFloor } from '../theme/lighting';
import { flat, gloss } from '../theme/materials';
import type { Ctx } from './context';

const S = 1.9;

/** Cena 2: o carro flutua, abre, e a interrogação que nasce dentro dele engole o quadro. */
export function vehicleQuestion({ envs, portal }: Ctx, next: () => FilmScene): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.light;
  scene.environmentIntensity = 0.95;
  scene.add(backdrop(0xf6f6f4, 0xcfd0d2, 0.55));
  const rig = new Rig(scene, { key: 1.6, dome: 1.1, at: [-4, 9, 6], reach: 8 });
  const floor = shadowFloor(-4.1, 0.42);
  scene.add(floor);

  const car = buildVehicle({ look: 'mono', body: '#1b1c1f', line: '#000000' });
  const pivot = new THREE.Group();
  pivot.scale.setScalar(S);
  car.root.position.set(0, -0.72, 0);
  pivot.add(car.root);
  scene.add(pivot);

  const ink = 0x0a0a0c;
  const mas = new Type('MAS VOCÊ', { cut: 'XM', size: 0.8, tracking: 0.02, material: flat(ink) });
  const conhece = new Type('CONHECE', { cut: 'CT', to: 'CB', size: 3, material: flat(ink) });
  const ele = new Type('ELE DE', { cut: 'XM', size: 0.8, tracking: 0.02, material: flat(ink), align: 'left' });
  const verdade = new Type('VERDADE?', { cut: 'XB', size: 1.35, material: flat(ink) });
  verdade.fit(8.1);
  scene.add(mas, conhece, ele, verdade);

  const ask = new THREE.Group();
  const q = new Type('?', { cut: 'XB', size: 8, depth: 1.5, bevel: 0.16, material: gloss({ color: 0x050506, roughness: 0.12 }) });
  const face = new Type('?', { cut: 'XB', size: 8, material: portal() });
  face.position.z = 0.93;
  ask.add(q, face);
  scene.add(ask);

  const T0 = CUT.question, tMas = at(1, 'mas'), tCon = at(1, 'conhece'), tMesmo = at(1, 'mesmo'), tOque = at(1, 'o'), tAc = at(1, 'acontece'), END = CUT.engine;
  const flash = tOque - 0.1;

  return {
    scene, rig, bloom: 0.12,
    portal: (t) => (t > END - 0.75 ? next() : null),
    update(t) {
      const arrive = ease(t, T0 - 0.6, T0 + 1.0, settle);
      const open = ease(t, flash, flash + 0.75, heavy) + 0.03 * Math.sin(Math.max(0, t - flash - 0.75) * 3);
      pivot.position.set(0, lerp(-7, -0.45, arrive) + Math.sin(t * 1.7) * 0.09 - open * 0.9, lerp(8, 0, arrive));
      pivot.rotation.set(0.17 + Math.sin(t * 1.3) * 0.015, track(t, [[T0 - 0.6, -3.6], [T0 + 1.15, -0.72, settle], [tMesmo, -0.62], [END, 0.05, smooth]]), 0.02);
      car.upper.position.y = open * 1.35;
      car.lower.position.y = open * 0.1;
      car.setClear(ease(t, flash + 0.05, flash + 0.6, smooth));
      car.upper.rotation.z = open * 0.07;
      car.engine(t * 7, open * 0.16, 1);
      const inside = open > 0.01;
      car.only((id) => id === 'wheels' || id === 'brakes' || (inside && id !== 'airbag'));
      floor.position.y = -4.1 - open * 0.7;

      const out = ease(t, tOque - 0.12, tOque + 0.32, leave);
      mas.position.set(0, 6.05, 0); mas.scale.setScalar(1.05);
      mas.each((c, n) => { c.o.position.y = -(1 - ease(t, tMas - 0.04 + stagger(c.i, n, 0.03), tMas + 0.42 + stagger(c.i, n, 0.03), settle)) * 1.2 + out * 1.3; });
      mas.mask(-0.42, 0.62);

      // CONHECE: nasce fina e achatada, engorda e estica atrás do carro.
      conhece.setWeight(ease(t, tCon + 0.02, tCon + 0.5, travel));
      const grow = spring(t - tCon + 0.08, 1.9, 0.55) * (1 - out);
      const wide = 9.75 / conhece.width;
      conhece.position.set(0, 2.35, -5);
      conhece.scale.set(wide, Math.max(0.0001, wide * 1.62 * grow), 1);
      conhece.visible = t > tCon - 0.08 && grow > 0.002;

      // ELE DE VERDADE?: levanta do chão, letra por letra.
      ele.position.set(-4.05, -4.55, 1.2);
      verdade.position.set(0, -5.72, 1.2);
      for (const [w, d] of [[ele, 0], [verdade, 0.14]] as const) {
        w.each((c, n) => {
          const k = spring(t - tMesmo + 0.05 - d - stagger(c.i, n, 0.026), 2.5, 0.6);
          c.o.rotation.x = -(1 - k) * 1.55 - out * 1.5;
          c.o.position.y = -(1 - k) * 0.6;
          c.o.position.z = (1 - k) * 1.5 + out * 3;
          c.o.scale.setScalar(k > 0.01 && out < 0.98 ? 1 : 0.001);
        });
      }

      // A interrogação cresce entre o motor e a lataria.
      const up = spring(t - tAc + 0.05, 1.7, 0.6);
      const dive = ease(t, END - 0.72, END + 0.03, heavy);
      ask.visible = up > 0.002;
      ask.position.set(lerp(0.9, 0, dive), lerp(1.7, 0.4, dive), lerp(2.6, 6, dive));
      ask.scale.setScalar(Math.max(0.001, up * lerp(0.6, 1, dive)));
      ask.rotation.set(0, (1 - up) * -3.4 + (1 - dive) * (0.42 + Math.sin(t * 2) * 0.05), (1 - dive) * -0.06);
      face.visible = t > END - 0.7;

      const dot = -8 * 0.27; // centro do ponto da interrogação
      return {
        pos: [lerp(track(t, [[T0 - 0.6, 3], [T0 + 1, 0, settle], [tOque, 0], [END, -1.6, smooth]]), 0, dive), lerp(track(t, [[T0, 0], [tOque, 0], [END - 0.7, 2.2, travel]]), dot + 0.4, dive), lerp(track(t, [[T0 - 0.6, GRID + 4], [tOque, GRID - 1.2, smooth], [END - 0.7, GRID - 1.5]]), 7.9, dive)],
        look: [0, lerp(track(t, [[tOque, 0], [END - 0.7, 0.4, travel]]), dot + 0.4, dive), 0],
        lens: 0.18 * (1 - dive),
        focus: undefined,
      };
    },
  };
}
