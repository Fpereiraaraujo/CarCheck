import * as THREE from 'three';
import { mesh, slab } from '../../components/shapes';
import { buildVehicle, FLOOR_Y, WHEEL } from '../../components/VehicleModel';
import { orbit } from '../../motion/camera';
import { stagger, track } from '../../motion/choreography';
import { ease, leave, lerp, settle, smooth, travel } from '../../motion/easing';
import { ring, spring } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import { brandFill, flat, steel } from '../../theme/materials';
import { mirrored, platform, studio, U, word } from '../palco';
import { at, CUT } from '../tempo';

export const S = 1.9;
export const FLOOR = (FLOOR_Y - 0.72) * S;

/** Cena 1, o desejo: o carro já está lá, girando na plataforma; a câmera entra pela roda da frente. */
export function usedCarHook(ctx: Ctx, next: () => FilmScene): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.55 });
  const car = buildVehicle({ look: 'mono', body: '#c4c8d8', line: '#1a1c33' });
  car.only((id) => id === 'wheels' || id === 'brakes');
  const pivot = new THREE.Group();
  pivot.scale.setScalar(S);
  car.root.position.y = -0.72;
  pivot.add(car.root);
  scene.add(pivot);
  const twin = mirrored(pivot, FLOOR);
  scene.add(twin.holder);
  const disc = platform(scene, FLOOR);

  const white = 0xf2f4ff;
  const voce = new Type('VOCÊ', { cut: 'XM', size: 0.95, tracking: 0.02, material: flat(white) });
  const compraria = new Type('COMPRARIA', { cut: 'XB', size: 1.3, material: flat(white) });
  const esse = new Type('ESSE', { cut: 'XM', size: 0.95, tracking: 0.02, material: flat(white) });
  const carro = new Type('CARRO?', { cut: 'CT', to: 'CB', size: 4, material: brandFill(U.coral, U.orange, -4, 4) });
  compraria.fit(7.1);
  scene.add(voce, compraria, esse, carro);

  // Etiqueta de venda pendurada, com peso.
  const hang = new THREE.Group();
  const tagG = new THREE.Group();
  mesh(tagG, slab(2.5, 1.15, 0.14, 0.2, 0.035), brandFill(U.coral, U.orange, -1, 5), [0, -1.35, 0]).receiveShadow = false;
  mesh(tagG, new THREE.TorusGeometry(0.12, 0.035, 14, 40), steel(), [0, -0.92, 0.07]);
  mesh(tagG, new THREE.CylinderGeometry(0.014, 0.014, 0.95, 8), steel(), [0, -0.42, 0.04]);
  word(tagG, 'VENDE-SE', 'XB', 0.225, flat(0xffffff), [0, -1.43, 0.09]);
  hang.add(tagG);
  scene.add(hang);

  const key = new THREE.PointLight(0xffffff, 0, 30, 1.6);
  scene.add(key);
  const gate = mesh(scene, new THREE.CircleGeometry(1, 96), ctx.portal(), [0, 0, 0], [0, 0, 0], false);
  const rim = mesh(scene, new THREE.TorusGeometry(1.03, 0.045, 20, 120), steel({ color: 0xdfe3ff, roughness: 0.14 }));

  const tV = at(0, 'você'), tC = at(0, 'compraria'), tCar = at(0, 'carro'), tAp = at(0, 'aparência'), END = CUT.reveal;
  const DIVE = END - 1.1;
  const wx = WHEEL.front * S, wy = (WHEEL.y - 0.72) * S, wz = (WHEEL.z + 0.1) * S;

  return {
    scene, rig, bloom: 0.3,
    portal: (t) => (t > END - 0.62 ? next() : null),
    update(t) {
      const dive = ease(t, DIVE, END, travel);
      // Gira rápido, freia e fica à deriva; no fim, de lado para a câmera.
      const yaw = track(t, [[-0.2, -3.3], [1.35, -0.78, settle], [DIVE - 0.1, -0.36, smooth], [END - 0.35, 0, travel]]);
      const press = 0.05 * ring(t - 0.25, 1.6, 3);
      pivot.rotation.set(0, yaw, 0);
      car.root.position.y = -0.72 - press * 0.35;
      car.engine(t * 5 + 3 * ease(t, -0.3, 1.2, settle), 0, 1);
      car.only((id) => id === 'wheels' || id === 'brakes');
      twin.sync();
      // Um brilho atravessa a lataria em "só pela aparência?".
      const gleam = ease(t, tAp - 0.45, tAp + 0.75, smooth);
      key.position.set(lerp(-9, 9, gleam), 4.5, 5.5); key.intensity = 270 * Math.sin(Math.PI * gleam);
      disc.marks.rotation.y = yaw; disc.g.rotation.y = 0;
      back.violet(0.1 + t * 0.03, 0.72, 0.62); back.coral(1.0 - t * 0.03, 0.42, 0.26);

      const out = ease(t, DIVE + 0.05, DIVE + 0.45, leave);
      voce.position.set(-2.15, 6.1, 0);
      voce.each((c, n) => { c.o.position.y = -(1 - ease(t, tV - 0.22 + stagger(c.i, n, 0.03), tV + 0.12 + stagger(c.i, n, 0.03), settle)) * 1.3 + out * 1.6; });
      voce.mask(-0.5, 0.72);
      compraria.position.set(0, 4.85, 0);
      compraria.each((c, n) => { const k = spring(t - tC + 0.14 - stagger(c.i, n, 0.022), 2.3, 0.6); c.o.rotation.x = (1 - k) * 1.6 + out * 1.6; c.o.position.y = (1 - k) * -0.8 + out * 1.5; c.o.scale.setScalar(k > 0.01 && out < 0.98 ? 1 : 0.001); });
      esse.position.set(-2.5, 3.72, -3);
      esse.each((c, n) => { const k = ease(t, tCar - 0.3 + stagger(c.i, n, 0.025), tCar + 0.02 + stagger(c.i, n, 0.025), settle); c.o.position.y = -(1 - k) * 1.3 + out * 1.6; });
      esse.mask(-0.5, 0.6);
      // CARRO? engorda atrás da carroceria.
      const g = spring(t - tCar + 0.08, 1.8, 0.55);
      carro.setWeight(ease(t, tCar, tCar + 0.55, travel));
      const w = 8.5 / carro.width;
      carro.position.set(0, 1.45 + out * 3, -5);
      carro.scale.set(w, Math.max(0.0001, w * 1.28 * g * (1 - out)), 1);
      carro.visible = g > 0.005 && out < 0.99;

      const h = spring(t - 0.55, 1.5, 0.5);
      hang.position.set(1.75 + out * 6, lerp(9, -0.95, h), 5.6);
      hang.visible = t > 0.55;
      tagG.rotation.set(0.05, 0.16 + 0.5 * ring(t - 0.75, 0.8, 1.3), 0.4 * ring(t - 0.8, 1.05, 1.1) + 0.12 * ring(t - tAp, 1.2, 1.6));

      // A roda vira a lente da próxima cena.
      const open = ease(t, END - 0.6, END - 0.2, travel);
      gate.visible = rim.visible = open > 0.001;
      const r = 0.33 * S;
      gate.position.set(wx, wy, wz + 0.12); gate.scale.setScalar(Math.max(0.001, open * r));
      rim.position.copy(gate.position); rim.scale.setScalar(Math.max(0.001, open * r));

      const far = orbit([0, 0.55, 0], track(t, [[0, 0.32], [1.2, -0.05, settle], [DIVE, 0.06, smooth]]), track(t, [[0, 0.03], [1.4, 0.13, settle]]), track(t, [[-0.1, 21], [1.1, 33.5, settle], [DIVE, 32, smooth]]));
      const mix = (a: number[], b: number[]) => a.map((v, i) => lerp(v, b[i]!, dive)) as [number, number, number];
      return { pos: mix(far.pos, [wx, wy, wz + 1.35]), look: mix(far.look, [wx, wy, 0]), roll: track(t, [[0, -0.09], [1, 0, settle], [DIVE, 0], [END, 0.5, travel]]), lens: 0.2 * (1 - dive), focus: lerp(30, 1.4, dive) };
    },
  };
}
