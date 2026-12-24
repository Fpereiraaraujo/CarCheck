import * as THREE from 'three';
import { at, start } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { buildSwarm } from '../components/DataSwarm';
import { buildPhone } from '../components/PhoneModel';
import { buildProduct } from '../components/ProductModel';
import { card, mesh, slab } from '../components/shapes';
import { buildVehicle, ENGINE, ENGINE_AT } from '../components/VehicleModel';
import { GRID } from '../motion/camera';
import { rand, stagger, track } from '../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, travel } from '../motion/easing';
import { ring, spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { labelGeometry, Type } from '../motion/typography';
import { BRAND } from '../theme/colors';
import marca from '../theme/marca.json';
import { backdrop, Rig, shadowFloor } from '../theme/lighting';
import { brandFill, flat } from '../theme/materials';
import type { Ctx } from './context';

/** Cena 9: tudo passa de novo, converge e assina. */
export function brandClosing({ envs, assets }: Ctx): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.dark;
  scene.environmentIntensity = 2.1;
  const back = backdrop(0x101114, 0x020203, 0.52);
  scene.add(back);
  const rig = new Rig(scene, { key: 3, dome: 1, at: [-4, 7, 8], reach: 9 });
  const coral = new THREE.PointLight(BRAND.coral, 0, 40, 1.2);
  const indigo = new THREE.PointLight(BRAND.indigo, 0, 40, 1.2);
  coral.position.set(-8, 2, -3); indigo.position.set(8, 3, -3);
  scene.add(coral, indigo);

  // Desfile.
  const motorCar = buildVehicle({ look: 'mono' });
  motorCar.upper.visible = motorCar.lower.visible = false;
  motorCar.only((id) => ENGINE.has(id));
  const motor = new THREE.Group(); motor.scale.setScalar(10); motorCar.root.position.set(-ENGINE_AT[0], -ENGINE_AT[1], -ENGINE_AT[2]); motor.add(motorCar.root);
  const full = buildVehicle({ look: 'mono', body: '#8d9096', line: '#0c0c0e' });
  full.only((id) => id === 'wheels' || id === 'brakes');
  const car = new THREE.Group(); car.scale.setScalar(1.75); full.root.position.y = -0.72; car.add(full.root);
  const product = buildProduct(assets.tex.serigrafia!); product.open(0);
  const scan = new THREE.Group(); product.root.position.y = -1.05; scan.add(product.root);
  const phone = buildPhone(assets.tex.inicio!);
  scene.add(motor, car, scan, phone.root);
  const swarm = buildSwarm(30, [flat(0x8b8d94), flat(0x55575f), flat(0x3a3b41)]);
  scene.add(swarm.root);
  const floor = shadowFloor(-1.45, 0.6);
  scene.add(floor);

  const white = 0xf4f4f2;
  const conhecer = new Type('CONHECER', { cut: 'CT', to: 'CB', size: 3, material: flat(white) });
  const e1 = new Type('É', { cut: 'XB', size: 2, material: flat(white) });
  const cuidar = new Type('CUIDAR.', { cut: 'XB', size: 2, material: brandFill(BRAND.coral, BRAND.orange, -4, 4) });
  cuidar.fit(8.2);
  const brand = new Type(marca.nome.toUpperCase(), { cut: 'MI', size: 1.3, material: flat(0xffffff) });
  brand.fit(7.7);
  const l1 = new Type('Conheça seu carro', { cut: 'NM', size: 0.8, material: flat(white) });
  const l2 = new Type('de verdade.', { cut: 'NB', size: 0.8, material: brandFill(BRAND.coral, BRAND.orange, -2, 2) });
  l1.fit(6.3); l2.scale.copy(l1.scale);
  scene.add(conhecer, e1, cuidar, brand, l1, l2);
  const symbol = mesh(scene, card(4.6, 4.6, 0.01), new THREE.MeshBasicMaterial({ map: assets.tex.simbolo!, transparent: true }), [0, 0, 0], [0, 0, 0], false);
  const cta = new THREE.Group();
  mesh(cta, slab(6.1, 1.1, 0.12, 0.54, 0.02), brandFill(BRAND.coral, BRAND.orange, -2.8, 2.8), [0, 0, 0], [0, 0, 0], false);
  const ct = mesh(cta, labelGeometry('Em breve para Android', 'EX'), flat(0xffffff), [0, 0, 0.09], [0, 0, 0], false);
  ct.scale.setScalar(4.9 / (ct.geometry.userData.width as number));
  scene.add(cta);

  const T0 = CUT.closing, tCui = at(11, 'cuidar'), tEnt = at(11, 'entender'), tAc = at(11, 'acontece'), LOGO = start(12) - 0.04, tCon = at(13, 'conheça'), tVer = at(13, 'verdade');
  const COME = at(11, 'ele') + 0.12;

  /** Passagem em curva: vem do fundo, desacelera na frente da câmera e some pelo lado oposto. */
  const pass = (o: THREE.Object3D, t: number, a: number, side: number, y: number, size: number) => {
    const i = ease(t, a, a + 0.34, settle);
    const e = ease(t, a + 0.36, a + 0.7, leave);
    o.visible = t > a && e < 0.995;
    o.position.set(side * (lerp(9, 0.6, i) - e * 11 - i * (t - a) * 1.2), y + (1 - i) * 2 - e * 1.5, lerp(-16, 0, i) + e * 12);
    o.rotation.set(0.18, side * (lerp(2.6, 0.35, i) - e * 1.4) + (t - a) * 0.8, side * (1 - i) * 0.4);
    o.scale.setScalar(size);
  };

  return {
    scene, rig, bloom: 0.35,
    update(t) {
      const glow = ease(t, LOGO - 0.35, LOGO + 0.7, smooth);
      back.set(new THREE.Color(0x101114).lerp(new THREE.Color(0x222a80), glow), new THREE.Color(0x020203).lerp(new THREE.Color(0x05061c), glow));
      scene.environment = glow > 0.02 ? envs.brand : envs.dark;
      scene.environmentIntensity = glow > 0.02 ? lerp(0.5, 2.1, glow) : 2.1; // evita o reflexo coral estourar no pouso
      coral.intensity = glow * 170; indigo.intensity = glow * 260;
      motorCar.engine(t * 9, 0.35 * (1 - ease(t, T0, T0 + 0.5)), 2);
      motorCar.only((id) => ENGINE.has(id));
      full.engine(t * 5, 0, 1);

      pass(motor, t, T0 - 0.12, 1, -0.3, 10);
      pass(scan, t, T0 + 0.42, -1, -0.2, 1.15);
      pass(car, t, T0 + 0.96, 1, -0.6, 1.9);
      pass(phone.root, t, T0 + 1.5, -1, -0.4, 1.15);

      // Dados soltos seguem o desfile e viram um anel ordenado antes de sumir.
      const order = ease(t, tEnt - 0.1, tAc, travel);
      const gather = ease(t, COME - 0.25, LOGO, leave);
      swarm.items.forEach(({ o, seed }) => {
        const a0 = rand(seed, 1) * 6.28 + t * 0.7, a1 = (seed / 30) * 6.283 + t * 0.55;
        const r = lerp(5 + rand(seed, 2) * 6, 7.2, order) * (1 - gather);
        const a = lerp(a0, a1, order);
        o.position.set(Math.cos(a) * r, lerp((rand(seed, 3) - 0.5) * 15, Math.sin(a) * 1.4 + 0.2, order) * (1 - gather), Math.sin(a) * r * 0.4 - 9);
        o.rotation.set(0, lerp(rand(seed, 4) * 2, -a + Math.PI / 2, order) * 0.5, lerp((rand(seed, 5) - 0.5) * 2, 0, order));
        o.scale.setScalar(Math.max(0.001, 0.8 * ease(t, T0 - 0.1, T0 + 0.5) * (1 - gather)));
        o.visible = gather < 0.99;
      });

      // CONHECER / É CUIDAR.
      const w = ease(t, tEnt - 0.05, tEnt + 0.4, travel);
      const cOut = ease(t, COME - 0.12, COME + 0.22, leave);
      conhecer.setWeight(w);
      const cs = 8.4 / conhecer.width;
      const ck = spring(t - tEnt + 0.12, 1.7, 0.58);
      conhecer.position.set(0, lerp(0.6, 2.5, ease(t, tAc - 0.25, tAc + 0.1)), 0.4);
      conhecer.scale.set(cs, Math.max(0.0001, cs * 1.95 * ck * (1 - cOut)), 1);
      conhecer.visible = ck > 0.01 && cOut < 0.99;
      const ek = spring(t - tAc + 0.05, 2, 0.55);
      e1.position.set(-3.45, -0.35, 0.4); e1.scale.setScalar(Math.max(0.001, 0.95 * ek * (1 - cOut))); e1.rotation.z = (1 - ek) * 1.5;
      cuidar.position.set(0, -2.35, 0.4);
      cuidar.each((c, n) => { const k = spring(t - tAc - 0.12 - stagger(c.i, n, 0.035), 2.1, 0.55); c.o.position.y = (1 - k) * -4 - cOut * 5; c.o.rotation.x = (1 - k) * 1.2; c.o.scale.setScalar(k > 0.01 && cOut < 0.98 ? 1 : 0.001); });

      // Convergência: celular e scanner pousam juntos.
      const land = t - (LOGO - 0.85);
      if (land > 0) {
        const p = spring(land, 1.35, 0.72), s = spring(land - 0.12, 1.45, 0.66);
        phone.root.visible = scan.visible = true;
        phone.root.position.set(lerp(-9, -0.95, p), lerp(5, 1.95, p), lerp(8, -0.9, p));
        phone.root.rotation.set(-0.04, lerp(-3, 0.36, p) + Math.sin(t * 1.1) * 0.13, 0.02);
        phone.root.scale.setScalar(0.88);
        scan.position.set(lerp(9, 1.6, s), lerp(6, 0.3, s) + Math.max(0, ring(land - 0.55, 2.6, 6)) * 0.12, lerp(9, 1.7, s));
        scan.rotation.set(0.1, lerp(5, -0.42, s) - Math.sin(t * 1.1) * 0.16, 0);
        scan.scale.setScalar(0.66);
        product.glow(0.5 + 0.5 * spring(t - LOGO - 0.1, 2, 0.5));
      }
      floor.visible = t > LOGO - 0.5;

      const sk = spring(t - LOGO + 0.05, 1.8, 0.55);
      symbol.position.set(0, 6.0, 0); symbol.scale.setScalar(Math.max(0.001, sk * 0.72)); symbol.rotation.y = (1 - sk) * 3; symbol.visible = sk > 0.01;
      brand.position.set(0, -2.45, 1);
      brand.setSpread(lerp(0.5, 0.02, ease(t, LOGO - 0.02, LOGO + 0.7, settle)));
      brand.each((c, n) => { const k = ease(t, LOGO + stagger(c.i, n, 0.03, 'center'), LOGO + 0.4 + stagger(c.i, n, 0.03, 'center'), settle); c.o.position.y = (1 - k) * -1.3; });
      brand.mask(-0.75, 0.9);
      const line = (x: Type, a: number, y: number) => { x.position.set(0, y, 1); x.each((c, n) => { const k = ease(t, a + stagger(c.i, n, 0.022), a + 0.4 + stagger(c.i, n, 0.022), settle); c.o.position.y = (1 - k) * -1; c.o.scale.setScalar(k > 0 ? 1 : 0.001); }); x.mask(-0.42, 0.72); };
      line(l1, tCon - 0.05, -3.5); line(l2, tVer - 0.12, -4.25);
      const q = spring(t - tVer - 0.45, 1.9, 0.55);
      cta.position.set(0, -5.35, 1); cta.scale.set(Math.max(0.001, q), Math.max(0.001, q), 1); cta.visible = q > 0.01;
      void heavy;
      return {
        pos: [track(t, [[T0 - 0.2, -2], [T0 + 0.6, 1.5, smooth], [T0 + 1.6, -1.4, smooth], [LOGO, 0, smooth], [35, 0.7, smooth]]), track(t, [[T0, 0.6], [LOGO, 0], [35, 0.25]]), track(t, [[T0 - 0.2, GRID - 3], [LOGO - 0.2, GRID, smooth], [LOGO + 0.25, GRID + 1.2, settle], [35, GRID - 0.6, smooth]])],
        look: [0, 0, 0],
        roll: track(t, [[T0 - 0.2, 0.12], [T0 + 0.5, -0.05, smooth], [T0 + 1.5, 0.04, smooth], [LOGO, 0, smooth]]),
        lens: 0.2,
      };
    },
  };
  void tCui;
}
