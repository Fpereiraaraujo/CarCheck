import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { buildSwarm } from '../components/DataSwarm';
import { buildProduct } from '../components/ProductModel';
import { mesh, slab } from '../components/shapes';
import { GRID } from '../motion/camera';
import { rand, stagger, track } from '../motion/choreography';
import { clamp, ease, heavy, leave, lerp, settle, smooth, span, travel } from '../motion/easing';
import { ring, spring, squash } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { labelGeometry, Type } from '../motion/typography';
import { BRAND } from '../theme/colors';
import { backdrop, Rig, shadowFloor } from '../theme/lighting';
import { brandFill, flat } from '../theme/materials';
import type { Ctx } from './context';

const S = 0.92;
const ROWS = [
  { a: 'MOTOR', b: '92 °C', c: BRAND.coral, d: BRAND.orange },
  { a: 'BATERIA', b: '14,1 V', c: BRAND.violet, d: BRAND.coral },
  { a: 'ROTAÇÃO', b: '850 RPM', c: BRAND.indigo, d: BRAND.violet },
];

/** Cena 5: o enxame vira o scanner; por ele a bagunça entra e sai em linhas com as cores da marca. */
export function scannerReveal({ envs, assets, portal }: Ctx, next: () => FilmScene): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.light;
  scene.add(backdrop(0xf6f6f4, 0xcfd0d2, 0.55));
  const rig = new Rig(scene, { key: 1.9, dome: 1.1, at: [-4, 9, 7], reach: 8 });
  const floor = shadowFloor(-3.4, 0.4);
  scene.add(floor);

  const product = buildProduct(assets.tex.serigrafia!);
  const holder = new THREE.Group();
  const model = new THREE.Group();
  product.root.position.y = -1.05;
  model.add(product.root);
  holder.add(model);
  scene.add(holder);
  // O painel frontal preto é a porta para o Raio-X.
  const gate = mesh(product.front, new THREE.PlaneGeometry(4.1, 2.08), portal(), [0, -0.02, 1.335], [0, 0, 0], false);

  const ink = 0x0a0a0c;
  const swarm = buildSwarm(40, [flat(ink), flat(0x6b6d74), flat(0x3a3b41)]);
  scene.add(swarm.root);
  // Só os que atravessam o scanner.
  const feed = ['P0301', '92 °C', '41 0C', '14,1 V', '7E8', '850 RPM', '43 01', '0105', '010C'].map((w, i) => mesh(scene, labelGeometry(w, i % 2 ? 'NB' : 'CB'), flat(i % 3 ? 0x3a3b41 : ink), [0, 0, 0], [0, 0, 0], false));

  const rows = ROWS.map((r) => {
    const g = new THREE.Group();
    const bar = mesh(g, slab(7.6, 0.92, 0.16, 0.44, 0.03), brandFill(r.c, r.d, -3.6, 3.6), [0, 0, 0]);
    bar.castShadow = true;
    const a = mesh(g, labelGeometry(r.a, 'XM'), flat(0xffffff), [0, 0, 0.12], [0, 0, 0], false);
    const b = mesh(g, labelGeometry(r.b, 'XB'), flat(0xffffff), [0, 0, 0.12], [0, 0, 0], false);
    a.scale.setScalar(0.3); b.scale.setScalar(0.4);
    a.position.x = -3.3 + (a.geometry.userData.width as number) * 0.15;
    b.position.x = 3.3 - (b.geometry.userData.width as number) * 0.2;
    scene.add(g);
    return { g, bar, a, b };
  });

  const dados = new Type('DADOS', { cut: 'XT', size: 1.75, tracking: 0.06, material: flat(ink) });
  dados.fit(7.6);
  const con = new Type('CONHECIMENTO', { cut: 'CB', size: 2, material: brandFill(BRAND.indigo, BRAND.coral, -3.6, 3.8) });
  scene.add(dados, con);

  const T0 = CUT.scanner, tCar = at(7, 'carcheck'), tTr = at(7, 'transforma'), tDa = at(7, 'dados'), tCo = at(7, 'conhecimento'), END = CUT.xray;
  const SNAP = tTr + 0.755; // cai na batida da trilha

  return {
    scene, rig, bloom: 0.1,
    portal: (t) => (t > END - 0.72 ? next() : null),
    update(t) {
      const born = spring(t - T0 + 0.16, 1.9, 0.5);
      const out = ease(t, END - 0.74, END - 0.36, leave);
      const dive = ease(t, END - 0.62, END + 0.02, heavy);
      swarm.items.forEach(({ o, seed }) => {
        const k = 1 - ease(t, T0 - 0.35 + rand(seed, 1) * 0.12, T0 + 0.2 + rand(seed, 1) * 0.2, heavy);
        const a = rand(seed, 2) * 6.28 + t * 2;
        const r = (4 + rand(seed, 3) * 7) * k;
        o.position.set(Math.cos(a) * r, Math.sin(a) * r * 1.6, 3 * k);
        o.rotation.z = a * 0.4 + k * 2;
        o.scale.setScalar(Math.max(0.001, k * 1.1));
        o.visible = k > 0.02;
      });

      // Abre em vista explodida e fecha com encaixe seco.
      const open = Math.min(spring(t - tCar - 0.02, 1.5, 0.72), 1.05) * (1 - ease(t, SNAP - 0.2, SNAP, (u) => u * u * u));
      const hit = t - SNAP;
      const chew = [0, 1, 2, 3, 4, 5, 6, 7, 8].reduce((s, i) => s + Math.max(0, ring(t - (SNAP + 0.28 + i * 0.085), 5, 14)), 0);
      product.open(open);
      product.glow(clamp(ease(t, SNAP, SNAP + 0.2) * 0.75 + chew * 0.6));
      const sq = squash(-0.16 * Math.max(0, ring(t - T0 - 0.02, 2.2, 6)) - 0.1 * ring(hit, 4, 9) + chew * 0.05);
      model.scale.set(...sq);
      const small = ease(t, SNAP + 0.02, SNAP + 0.42, travel);
      holder.scale.setScalar(Math.max(0.001, born * S * lerp(lerp(1, 0.8, open), 0.84, small)));
      holder.position.set(0, lerp(lerp(-0.2, -0.6, open), 1.05, small) + Math.sin(t * 1.9) * 0.06, 0);
      model.rotation.set(track(t, [[T0 - 0.2, 0.5], [tCar + 0.1, 0.22, settle], [SNAP, 0.3], [SNAP + 0.5, 0.12, settle], [END - 0.3, 0, travel]]), track(t, [[T0 - 0.2, -7.2], [tCar + 0.25, -0.62, settle], [SNAP - 0.2, -0.98, smooth], [SNAP + 0.5, -0.34, settle], [END - 0.72, 0.22, smooth], [END - 0.25, 0, travel]]), 0);

      // Entrada: torta, por cima, pelo conector.
      const mouth = holder.position.y + 3.0;
      feed.forEach((f, i) => {
        const a = SNAP - 0.12 + i * 0.085;
        const k = span(t, a, a + 0.5);
        f.visible = k > 0 && k < 1;
        const e = k * k;
        f.position.set((rand(i, 1) - 0.5) * 9 * (1 - e) , lerp(8.6, mouth - 1.0, e), lerp(3.4, 0, e));
        f.rotation.set(0, (1 - e) * 1.2, (rand(i, 2) - 0.5) * 2.6 * (1 - e));
        f.scale.set(lerp(0.75, 0.18, e ** 2), lerp(0.75, 0.55, e), 1);
      });
      // Saída: três linhas limpas.
      rows.forEach(({ g, bar, a, b }, i) => {
        const t1 = SNAP + 0.52 + i * 0.16;
        const w = spring(t - t1, 1.9, 0.68);
        const dn = ease(t, t1 - 0.05, t1 + 0.36, settle);
        g.visible = t > t1 - 0.05 && out < 0.99;
        g.position.set(0, lerp(-0.9, -2.45 - i * 1.1, dn) - out * 7, lerp(-0.5, 0.9, dn));
        g.rotation.x = (1 - dn) * -1.2;
        bar.scale.x = Math.max(0.02, w);
        const tx = ease(t, t1 + 0.12, t1 + 0.4, settle);
        a.scale.set(0.3, 0.3 * tx + 0.0001, 1); b.scale.set(0.4, 0.4 * tx + 0.0001, 1);
      });

      // DADOS vira CONHECIMENTO: cada coluna tomba e mostra a palavra nova.
      dados.position.set(0, 5.75, 0.5);
      const flip = tCo - 0.02;
      dados.each((c, n) => {
        const k = spring(t - tDa + 0.08 - stagger(c.i, n, 0.035), 2.4, 0.5);
        const f = ease(t, flip + c.i * 0.045, flip + 0.2 + c.i * 0.045, leave);
        c.o.rotation.set(f * 1.571, 0, (1 - k) * (rand(c.i, 4) - 0.5) * 3 + (1 - f) * (rand(c.i, 5) - 0.5) * 0.22);
        c.o.position.y = (1 - k) * 2 + (rand(c.i, 6) - 0.5) * 0.5;
        c.o.scale.setScalar(k > 0.01 && f < 0.99 ? Math.max(0.001, Math.min(1.1, k)) : 0.001);
      });
      const s = 7.9 / con.width;
      con.position.set(0, 5.75 + out * 5, 0.5); con.scale.set(s, s * 1.75, s);
      con.each((c, n) => {
        const k = spring(t - flip - 0.12 - (c.i / n) * 0.24, 2.2, 0.6);
        c.o.rotation.x = -(1 - k) * 1.571;
        c.o.scale.setScalar(k > 0.01 ? 1 : 0.001);
      });

      const door = ease(t, END - 0.72, END - 0.42, travel);
      gate.visible = door > 0.001;
      gate.scale.set(Math.max(0.001, door), Math.max(0.001, door), 1);
      floor.position.y = lerp(-3.6, -7, small);
      const gy = holder.position.y - 1.05 * holder.scale.y;
      return {
        pos: [lerp(track(t, [[T0 - 0.3, 0], [tCar, 0.6, smooth], [SNAP, -0.8, smooth], [END - 0.7, 0]]), 0, dive), lerp(track(t, [[T0 - 0.3, 0], [SNAP, 0.7, smooth], [END - 0.7, 0]]), gy, dive), lerp(track(t, [[T0 - 0.3, GRID], [tCar + 0.6, GRID - 3, travel], [SNAP + 0.4, GRID, travel]]), 3.0, dive)],
        look: [0, lerp(0, gy, dive), 0],
        roll: ring(hit, 6, 9) * 0.012,
        lens: 0.22 * (1 - dive),
      };
    },
  };
}
