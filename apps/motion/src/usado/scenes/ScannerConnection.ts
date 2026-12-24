import * as THREE from 'three';
import { buildPhone } from '../../components/PhoneModel';
import { buildProduct } from '../../components/ProductModel';
import { mesh, slab } from '../../components/shapes';
import { GRID } from '../../motion/camera';
import { rand, stagger, track } from '../../motion/choreography';
import { clamp, ease, heavy, leave, lerp, settle, smooth, span, travel } from '../../motion/easing';
import { ring, spring, squash } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { labelGeometry, Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import { brandFill, flat, graphite, light, matte } from '../../theme/materials';
import { studio, U } from '../palco';
import { at, CUT, HIT } from '../tempo';
import { phonePose } from './phonePose';

const DATA = ['P0301', '92 °C', '14,1 V', '850 RPM', '0 km/h', 'P0420', '010C', '7E8'];

/** Cena 4, a solução: as leituras se organizam e viram o scanner; ele abre, fecha, encaixa na porta e manda tudo para o celular. */
export function scannerConnection(ctx: Ctx): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.9, rig: { key: 3.4, dome: 1.1 }, rim: 420 });
  const product = buildProduct(ctx.assets.tex.serigrafia!);
  const model = new THREE.Group();
  product.root.position.y = -1.05;
  model.add(product.root);
  scene.add(model);

  // Mosaico de leituras com o contorno do scanner.
  const COLS = 9, ROWS = 11;
  const tiles = Array.from({ length: COLS * ROWS }, (_, i) => {
    const m = mesh(scene, i % 3 ? slab(0.5, 0.27, 0.05, 0.06, 0.012, undefined, 1) : labelGeometry(DATA[(i / 3) % DATA.length | 0]!, 'NB'), flat([0x3b3f9c, U.violet, U.coral, 0x5a60c8, U.ice][Math.floor(rand(i, 8) * 5)]!), [0, 0, 0], [0, 0, 0], false);
    const c = i % COLS, r = Math.floor(i / COLS);
    return { m, i, x: (c - (COLS - 1) / 2) * 0.56, y: (r - (ROWS - 1) / 2) * 0.36 + 0.2, s: i % 3 ? 1 : 0.13 };
  });

  // Porta OBD2 genérica (fêmea), com a boca para baixo.
  const port = new THREE.Group();
  mesh(port, slab(5.4, 2.9, 1.5, 0.3, 0.06, [4.3, 1.95, 0.24]), matte({ color: 0x23264a, roughness: 0.45, clearcoat: 0.4 }), [0, 0, 0], [Math.PI / 2, 0, 0]);
  mesh(port, slab(7.4, 0.35, 3.5, 0.14, 0.04), graphite({ color: 0x3d4170 }), [0, 0.9, 0]);
  for (const s of [-1, 1]) mesh(port, new THREE.CylinderGeometry(0.2, 0.2, 0.12, 6), graphite({ color: 0x9aa1da }), [s * 3.2, 0.66, 1.2]);
  const halo = mesh(port, new THREE.TorusGeometry(2.9, 0.03, 10, 120), light(U.coral, 1.8), [0, -0.75, 0], [Math.PI / 2, 0, 0], false);
  scene.add(port);

  const inv = new Type('INVESTIGUE', { cut: 'CT', to: 'CB', size: 3, material: brandFill(U.coral, U.orange, -4, 4) });
  const antes = new Type('ANTES DE', { cut: 'XM', size: 0.9, tracking: 0.02, material: flat(0xf2f4ff) });
  const comprar = new Type('COMPRAR.', { cut: 'XB', size: 1.3, material: flat(0xf2f4ff) });
  comprar.fit(7.6);
  scene.add(inv, antes, comprar);

  const phone = buildPhone(ctx.assets.live[0]!);
  scene.add(phone.root);
  const stream = Array.from({ length: 26 }, (_, i) => mesh(scene, labelGeometry(DATA[i % DATA.length]!, i % 2 ? 'NB' : 'XB'), light([U.ice, U.violet, U.coral, U.ice][i % 4]!, 1), [0, 0, 0], [0, 0, 0], false));

  const T0 = CUT.scanner, tInv = at(2, 'raiox'), tVo = at(2, 'você'), tCo = at(2, 'consulta'), END = CUT.board;
  const { snap, plug } = HIT;
  return {
    scene, rig, bloom: 0.35,
    update(t) {
      back.violet(0.3 + 0.1 * Math.sin(t), 0.62, 0.6); back.coral(0.85, 0.35, 0.3);
      const born = ease(t, T0 + 0.3, T0 + 0.62, settle);
      tiles.forEach(({ m, i, x, y, s }) => {
        const k = ease(t, T0 - 0.2 + rand(i, 1) * 0.16, T0 + 0.3 + rand(i, 1) * 0.14, settle);
        const a = rand(i, 2) * 6.28, r = 6 + rand(i, 3) * 9;
        const pop = ease(t, T0 + 0.34 + rand(i, 5) * 0.12, T0 + 0.7 + rand(i, 5) * 0.12, leave);
        m.position.set(lerp(Math.cos(a) * r, x * (1 + pop * 1.6), k), lerp(Math.sin(a) * r * 1.5, y * (1 + pop * 1.6), k), lerp(14 * rand(i, 4), 1.6, k) + pop * 5);
        m.rotation.set((1 - k) * 4 + pop * 3 * (rand(i, 6) - 0.5), (1 - k) * 5, 0);
        m.scale.setScalar(Math.max(0.001, s * (1 - pop)));
        m.visible = pop < 0.98;
      });

      // Nasce girando, abre no "você consulta" e fecha seco.
      const open = Math.min(1.04, spring(t - tVo + 0.08, 1.7, 0.72)) * (1 - ease(t, snap - 0.17, snap, (u) => u * u * u));
      const up = ease(t, snap + 0.12, plug, (u) => u * u);
      const drop = ease(t, plug + 0.3, END - 0.05, travel);
      product.open(open);
      product.glow(clamp(0.1 + ease(t, plug, plug + 0.15) * 0.9 + 0.4 * Math.max(0, ring(t - plug, 5, 5))));
      const sq = squash(-0.12 * ring(t - snap, 4, 9) - 0.06 * ring(t - plug, 5, 9));
      model.scale.set(sq[0] * 0.98, sq[1] * 0.98, sq[2] * 0.98).multiplyScalar(Math.max(0.001, born * lerp(1, 0.84, open)));
      model.position.set(0, lerp(lerp(0, -0.35, open), 0.75, up) + drop * 9.5, 0);
      model.rotation.set(track(t, [[T0 + 0.2, 0.6], [tVo, 0.25, settle], [snap, 0.32], [plug, 0.06, travel]]), track(t, [[T0 + 0.2, -8.2], [tVo + 0.15, -0.7, settle], [snap, -1.05, smooth], [plug - 0.05, 0, travel], [END, 0.25, smooth]]), track(t, [[T0 + 0.2, 0.5], [tVo, 0, settle]]));

      const pin = ease(t, snap - 0.15, plug - 0.12, settle);
      port.position.set(0, lerp(12, 3.7, pin) + 0.12 * Math.max(0, ring(t - plug, 4, 8)) + drop * 9.5, 0);
      port.rotation.x = 0.06;
      port.visible = pin > 0.001;
      const hr = ease(t, plug, plug + 0.4, settle);
      halo.visible = t > plug && hr < 0.99; halo.scale.setScalar(1 + hr * 0.7);

      // INVESTIGUE atrás do scanner; ANTES DE COMPRAR. por baixo.
      const out = ease(t, plug - 0.38, plug - 0.02, leave);
      const g = spring(t - tInv - 0.14, 1.8, 0.6) * (1 - out);
      inv.setWeight(ease(t, tInv + 0.14, tInv + 0.7, travel));
      const w = 9.0 / inv.width;
      inv.position.set(0, 4.75, -4); inv.scale.set(w, Math.max(0.0001, w * 1.75 * g), 1); inv.visible = g > 0.004;
      antes.position.set(0, -3.75, 1.5); comprar.position.set(0, -4.95, 1.5);
      const lo = ease(t, plug + 0.05, plug + 0.4, leave);
      antes.each((c, n) => { const k = ease(t, tVo - 0.1 + stagger(c.i, n, 0.02), tVo + 0.24 + stagger(c.i, n, 0.02), settle); c.o.position.y = -(1 - k) * 1.2 + lo * 1.3; });
      antes.mask(-0.42, 0.6);
      comprar.each((c, n) => { const k = spring(t - tCo + 0.3 - stagger(c.i, n, 0.025, 'center'), 2.4, 0.6); c.o.rotation.y = (1 - k) * 1.7 + lo * 1.6; c.o.scale.setScalar(k > 0.01 && lo < 0.98 ? Math.max(0.001, Math.min(1.08, k)) : 0.001); });

      // Leituras descem em fila do scanner para a tela.
      phonePose(phone.root, t);
      phone.show(ctx.assets.live[0]!);
      phone.root.visible = t > plug + 0.2;
      stream.forEach((m, i) => {
        const a = plug + 0.16 + i * 0.03;
        const k = span(t, a, a + 0.5);
        m.visible = k > 0 && k < 1;
        const e = smooth(k), y0 = model.position.y - 2.2;
        const swirl = Math.sin(k * Math.PI);
        m.position.set(lerp(0, phone.root.position.x, e) + Math.cos(i * 2.4 + k * 5) * 1.5 * swirl, lerp(y0, phone.root.position.y + 1.5, e), lerp(1, phone.root.position.z + 0.6, e) + Math.sin(i * 2.4 + k * 5) * 1.5 * swirl);
        m.scale.setScalar(0.34 * (1 - 0.6 * e));
      });
      void heavy;
      return {
        pos: [track(t, [[T0, 0], [tVo, 1.6, smooth], [snap, -1.4, smooth], [END - 0.3, 0, travel]]), track(t, [[T0, 0], [snap, 0.9, smooth], [plug, -1.6, travel], [END - 0.1, 0, travel]]), track(t, [[T0 - 0.1, GRID - 11], [T0 + 0.7, GRID, settle], [snap - 0.1, GRID - 3, smooth], [plug, GRID, travel]])],
        look: [0, track(t, [[snap, 0], [plug, 0.4, travel], [END - 0.1, 0, travel]]), 0],
        roll: track(t, [[T0 - 0.1, -0.35], [T0 + 0.6, 0, settle]]) + 0.012 * ring(t - snap, 6, 9) + 0.01 * ring(t - plug, 6, 9),
        lens: 0.2,
      };
    },
  };
}
