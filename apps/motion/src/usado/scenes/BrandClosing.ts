import * as THREE from 'three';
import { buildPhone } from '../../components/PhoneModel';
import { buildProduct } from '../../components/ProductModel';
import { card, mesh, slab } from '../../components/shapes';
import { buildVehicle } from '../../components/VehicleModel';
import { GRID } from '../../motion/camera';
import { rand, stagger, track } from '../../motion/choreography';
import { ease, leave, lerp, settle, smooth, travel } from '../../motion/easing';
import { ring, spring } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { labelGeometry, Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import marca from '../../theme/marca.json';
import { brandFill, flat } from '../../theme/materials';
import { mirrored, platform, studio, U } from '../palco';
import { at, CUT, HIT } from '../tempo';
import { FLOOR, S } from './UsedCarHook';

/** Cena 7, encerramento: o carro da abertura se reconstrói na mesma plataforma; celular e scanner pousam na frente e a marca assina. */
export function brandClosing(ctx: Ctx): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.55 });
  const world = new THREE.Group();
  scene.add(world);
  const car = buildVehicle({ look: 'brand', body: '#c4c8d8', line: '#1a1c33' });
  const pivot = new THREE.Group();
  pivot.scale.setScalar(S);
  car.root.position.y = -0.72;
  pivot.add(car.root);
  world.add(pivot);
  const twin = mirrored(pivot, FLOOR);
  world.add(twin.holder);
  const disc = platform(world, FLOOR);

  const white = 0xf2f4ff;
  const antes = new Type('ANTES DE', { cut: 'XM', size: 1, tracking: 0.02, material: flat(white) });
  const comprar = new Type('COMPRAR,', { cut: 'XB', size: 1.4, material: flat(white) });
  comprar.fit(7.4);
  const conheca = new Type('CONHEÇA.', { cut: 'CT', to: 'CB', size: 3, material: brandFill(U.coral, U.orange, -4, 4) });
  scene.add(antes, comprar, conheca);

  const phone = buildPhone(ctx.assets.tex.inicio!);
  const product = buildProduct(ctx.assets.tex.serigrafia!);
  product.open(0);
  const scan = new THREE.Group();
  product.root.position.y = -1.05;
  scan.add(product.root);
  scene.add(phone.root, scan);

  const symbol = mesh(scene, card(4.6, 4.6, 0.01), new THREE.MeshBasicMaterial({ map: ctx.assets.tex.simbolo!, transparent: true }), [0, 0, 0], [0, 0, 0], false);
  const brand = new Type(marca.nome.toUpperCase(), { cut: 'MI', size: 1.3, material: flat(0xffffff) });
  brand.fit(6.6);
  const line = new Type('Seu carro, por dentro.', { cut: 'EX', size: 0.8, material: flat(white) });
  line.fit(5.6);
  scene.add(brand, line);
  const cta = new THREE.Group();
  mesh(cta, slab(6.1, 1.1, 0.12, 0.54, 0.02), brandFill(U.coral, U.orange, -3, 3), [0, 0, 0], [0, 0, 0], false);
  const ct = mesh(cta, labelGeometry('Em breve para Android', 'EX'), flat(0xffffff), [0, 0, 0.09], [0, 0, 0], false);
  ct.scale.setScalar(4.9 / (ct.geometry.userData.width as number));
  scene.add(cta);

  const T0 = CUT.closing, tAn = at(6, 'antes'), tCo = at(6, 'comprar'), tCh = at(6, 'conheça'), D = CUT.end;
  const { body, logo } = HIT;
  return {
    scene, rig, bloom: 0.32,
    update(t) {
      const away = ease(t, logo - 0.5, logo + 0.35, travel);
      const yaw = track(t, [[T0 - 0.1, -2.6], [body, -0.85, settle], [logo - 0.4, -0.55, smooth], [D, -0.3, smooth]]);
      pivot.rotation.y = yaw; disc.marks.rotation.y = yaw;
      // Tudo o que foi desmontado volta para o lugar; a carroceria fecha por último.
      car.engine(t * 6, 0, 1);
      for (const p of car.parts.values()) {
        const i = p.id.length + p.id.charCodeAt(0);
        const k = ease(t, T0 - 0.15 + rand(i, 1) * 0.25, body - 0.35 + rand(i, 1) * 0.2, travel);
        p.group.position.set((rand(i, 2) - 0.5) * 5 * (1 - k), (0.4 + rand(i, 3) * 2.4) * (1 - k), (rand(i, 4) - 0.5) * 4 * (1 - k));
        p.group.visible = p.id !== 'airbag' && (t < body + 0.05 || p.id === 'wheels' || p.id === 'brakes');
      }
      const fall = ease(t, body - 0.5, body, (u) => u * u);
      const bump = ring(t - body, 2.4, 6) * 0.05;
      car.lower.position.y = (1 - fall) * 2.6 - bump; car.upper.position.y = (1 - fall) * 3.8 - bump;
      car.lower.visible = car.upper.visible = t > body - 0.5;
      twin.sync();
      world.position.set(0, lerp(0, 0.95, away), lerp(0, -7.5, away));
      back.violet(lerp(0.15, 0.5, away), lerp(0.7, 0.62, away), 0.62 + away * 0.25); back.coral(lerp(0.95, 0.75, away), lerp(0.4, 0.16, away), 0.26 + away * 0.2);

      const out = ease(t, logo - 0.38, logo - 0.05, leave);
      antes.position.set(-0.75, 6.1, 0);
      antes.each((c, n) => { const k = ease(t, tAn - 0.12 + stagger(c.i, n, 0.025), tAn + 0.22 + stagger(c.i, n, 0.025), settle); c.o.position.y = -(1 - k) * 1.3 + out * 1.5; });
      antes.mask(-0.5, 0.6);
      comprar.position.set(0, 4.8, 0);
      comprar.each((c, n) => { const k = spring(t - tCo + 0.14 - stagger(c.i, n, 0.028), 2.3, 0.6); c.o.position.y = (1 - k) * 2.2 + out * 5; c.o.rotation.z = (1 - k) * -0.9; c.o.scale.setScalar(k > 0.01 && out < 0.98 ? 1 : 0.001); });
      const g = spring(t - tCh + 0.08, 1.8, 0.56) * (1 - out);
      conheca.setWeight(ease(t, tCh, tCh + 0.5, travel));
      const w = 9.0 / conheca.width;
      conheca.position.set(0, 2.35, -4); conheca.scale.set(w, Math.max(0.0001, w * 1.45 * g), 1); conheca.visible = g > 0.005;

      // Celular e scanner em primeiro plano.
      const p = spring(t - logo + 0.45, 1.35, 0.74), s = spring(t - logo + 0.3, 1.45, 0.68);
      phone.root.visible = p > 0.005; scan.visible = s > 0.005;
      phone.root.position.set(lerp(-9, -1.25, p), lerp(-7, 0.35, p), lerp(9, 1.2, p));
      phone.root.rotation.set(-0.05, lerp(-3.4, 0.38, p) + Math.sin(t * 1.1) * 0.08, 0.03);
      phone.root.scale.setScalar(0.72);
      scan.position.set(lerp(9, 1.75, s), lerp(-7, -0.75, s), lerp(10, 2.6, s));
      scan.rotation.set(0.12, lerp(5, -0.4, s) - Math.sin(t * 1.1) * 0.12, 0);
      scan.scale.setScalar(0.56);
      product.glow(0.4 + 0.6 * ease(t, logo, logo + 0.5, smooth));

      const sk = spring(t - logo + 0.02, 1.8, 0.58);
      symbol.position.set(0, 5.55, 0); symbol.scale.setScalar(Math.max(0.001, sk * 0.46)); symbol.rotation.y = (1 - sk) * 3; symbol.visible = sk > 0.01;
      brand.position.set(0, -3.5, 3);
      brand.setSpread(lerp(0.5, 0.02, ease(t, logo - 0.05, logo + 0.65, settle)));
      brand.each((c, n) => { const k = ease(t, logo - 0.05 + stagger(c.i, n, 0.028, 'center'), logo + 0.35 + stagger(c.i, n, 0.028, 'center'), settle); c.o.position.y = (1 - k) * -1.3; });
      brand.mask(-0.75, 0.9);
      line.position.set(0, -4.45, 3);
      line.each((c, n) => { const k = ease(t, logo + 0.55 + stagger(c.i, n, 0.014), logo + 0.9 + stagger(c.i, n, 0.014), settle); c.o.position.y = -(1 - k); });
      line.mask(-0.42, 0.72);
      const q = spring(t - logo - 1.0, 1.9, 0.58);
      cta.position.set(0, -5.65, 3); cta.scale.set(Math.max(0.001, q * 0.9), Math.max(0.001, q * 0.9), 1); cta.visible = q > 0.01;
      return {
        pos: [track(t, [[T0 - 0.1, 1.1], [body, -0.8, smooth], [logo, 0.6, smooth], [D, -0.5, smooth]]), track(t, [[T0 - 0.05, -7], [T0 + 0.5, 3.4, settle], [logo - 0.3, 3.2], [logo + 0.4, 1.2, travel]]), track(t, [[T0 - 0.1, GRID - 1], [body, GRID, smooth], [logo - 0.3, GRID - 1, smooth], [logo + 0.3, GRID + 0.4, travel], [D, GRID - 0.6, smooth]])],
        look: [0, track(t, [[T0 - 0.05, -5], [T0 + 0.5, 0.5, settle], [logo + 0.4, 0.1, travel]]), 0],
        roll: 0.012 * ring(t - body, 5, 8),
        lens: 0.2,
      };
    },
  };
}
