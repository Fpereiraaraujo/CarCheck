import * as THREE from 'three';
import { cropCard } from '../../components/FloatingCards';
import { buildPhone } from '../../components/PhoneModel';
import { mesh, slab } from '../../components/shapes';
import { GRID } from '../../motion/camera';
import { stagger, track } from '../../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, travel } from '../../motion/easing';
import { ring, spring, squash } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { labelGeometry, Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import { brandFill, flat, light, porcelain, steel } from '../../theme/materials';
import { studio, U, word } from '../palco';
import { at, CUT } from '../tempo';

/** Distância entre as três paradas da câmera. */
const STEP = 15;
const TOP = 9.1; // diferença do exemplo da tela: pedido 41.900, referência 38.400

/** Ainda RaioX AI para o comprador: vistoria, preço de referência e laudo, uma parada de câmera para cada verbo da narração. */
export function purchaseDecision(ctx: Ctx): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.55, rig: { reach: 12 } });
  const { tex } = ctx.assets;

  // Parada 1: vistoria guiada.
  const A = new THREE.Group();
  const p1 = buildPhone(tex.vistoria!);
  A.add(p1.root);
  const c1 = cropCard(tex.vistoria!, { rect: [0.047, 0.201, 0.951, 0.4914], radius: 0.05 }, 6.3);
  const n1 = cropCard(tex.vistoria!, { rect: [0.03, 0.078, 0.951, 0.19], radius: 0.04 }, 6.3);
  A.add(c1, n1);
  const avalie = new Type('AVALIE.', { cut: 'XB', size: 2, material: flat(0xf2f4ff) });
  avalie.fit(7.5);
  A.add(avalie);

  // Parada 2: preço pedido contra a tabela, com a régua da tela em 3D.
  const B = new THREE.Group();
  const c2 = cropCard(tex.preco!, { rect: [0.047, 0.2345, 0.951, 0.4367], radius: 0.05 }, 7.2);
  B.add(c2);
  const bar = mesh(B, slab(7.2, 0.2, 0.2, 0.1, 0.04), steel({ color: 0x4a50a8, roughness: 0.35 }), [0, 1.35, 0.6]);
  const fill = mesh(B, slab(1, 0.22, 0.22, 0.1, 0.03), brandFill(U.amber, U.orange, STEP - 1, STEP + 3), [0, 1.35, 0.62], [0, 0, 0], false);
  mesh(B, slab(0.12, 0.9, 0.3, 0.05, 0.02), flat(0xf2f4ff), [0, 1.35, 0.6], [0, 0, 0], false);
  word(B, 'FIPE', 'NB', 0.34, flat(0xf2f4ff), [0, 0.52, 0.7]);
  const knob = mesh(B, new THREE.SphereGeometry(0.36, 40, 28), porcelain({ color: U.amber, roughness: 0.25 }), [0, 1.35, 0.75]);
  const digits = Array.from({ length: 92 }, (_, i) => `${(i / 10).toFixed(1).replace('.', ',')}%`);
  const num = mesh(B, new THREE.BufferGeometry(), flat(U.amber), [0, 4.45, 0.4], [0, 0, 0], false);
  num.scale.setScalar(1.55);
  const acima = new Type('acima da referência', { cut: 'NM', size: 0.8, material: flat(0xf2f4ff) });
  acima.fit(6.2);
  B.add(acima);

  // Parada 3: laudo e DECIDA em letra maciça.
  const C = new THREE.Group();
  const p3 = buildPhone(tex.laudo!);
  C.add(p3.root);
  const decida = new Type('DECIDA.', { cut: 'XB', size: 1.9, depth: 0.55, bevel: 0.05, material: porcelain({ color: U.coral, emissive: new THREE.Color(U.coral), emissiveIntensity: 0.22 }) });
  decida.fit(7.5);
  const ds = decida.scale.x;
  C.add(decida);
  const pdf = cropCard(tex.laudo!, { rect: [0.03, 0.8655, 0.968, 0.9335], radius: 0.075 }, 6.6);
  C.add(pdf);
  const wave = mesh(C, new THREE.TorusGeometry(1, 0.02, 8, 120), light(U.coral, 1.5), [0, 4.6, 0.2], [0, 0, 0], false);

  A.position.x = 0; B.position.x = STEP; C.position.x = STEP * 2;
  scene.add(A, B, C);

  const T0 = CUT.decide, tMi = at(5, 'mais'), tAv = at(5, 'avaliar'), tNe = at(5, 'negociar'), tTo = at(5, 'tomar'), tDe = at(5, 'decisão'), END = CUT.closing;
  const GO2 = tNe - 0.28, GO3 = tTo - 0.22;
  return {
    scene, rig, bloom: 0.25,
    update(t) {
      const x = track(t, [[GO2, 0], [GO2 + 0.42, STEP, travel], [GO3, STEP], [GO3 + 0.42, STEP * 2, travel]]);
      rig.target.position.x = x;
      back.violet(0.15 + 0.02 * x, 0.7, 0.58); back.coral(1 - 0.012 * x, 0.3, 0.26);

      const k1 = spring(t - T0 + 0.12, 1.4, 0.72);
      p1.root.position.set(0.2, lerp(-11, -1.5, k1), -3.4); p1.root.rotation.set(-0.05, lerp(-2.4, 0.24, k1) - (t - T0) * 0.16, 0.03); p1.root.scale.setScalar(1.3); p1.dim(0.6);
      [n1, c1].forEach((c, i) => {
        const k = spring(t - tMi + 0.08 - i * 0.16, 1.7, 0.66);
        c.visible = k > 0.01;
        c.position.set((i ? 0.25 : -0.25) + (1 - k) * (i ? 8 : -8), i ? -2.0 : 1.3, 1 + i * 0.6);
        c.rotation.set(0, (i ? -0.16 : 0.14) + (1 - k) * (i ? -1.6 : 1.6), 0);
      });
      // AVALIE. rola como um hodômetro.
      avalie.position.set(0, 4.75, 0);
      avalie.each((c, n) => { const k = ease(t, tAv - 0.3 + stagger(c.i, n, 0.035), tAv + 0.12 + stagger(c.i, n, 0.035), settle); c.o.position.y = (1 - k) * (c.i % 2 ? 2.6 : -2.6); c.o.rotation.x = (1 - k) * (c.i % 2 ? -1.4 : 1.4); });
      avalie.mask(-0.82, 0.9);

      const v = ease(t, tNe - 0.05, tNe + 0.55, settle);
      num.geometry = labelGeometry(digits[Math.round(v * TOP * 10)]!, 'XB');
      const nk = spring(t - tNe + 0.2, 2, 0.6);
      num.scale.setScalar(Math.max(0.001, 1.5 * nk)); num.visible = nk > 0.01;
      acima.position.set(0, 2.85, 0.4);
      acima.each((c, n) => { const k = ease(t, tNe + 0.1 + stagger(c.i, n, 0.012), tNe + 0.4 + stagger(c.i, n, 0.012), settle); c.o.position.y = -(1 - k) * 0.9; });
      acima.mask(-0.42, 0.6);
      knob.position.x = v * 1.65; knob.scale.setScalar(1 + 0.25 * Math.max(0, ring(t - tNe - 0.4, 3, 6)));
      fill.position.x = v * 0.82; fill.scale.x = Math.max(0.001, v * 1.65);
      const k2 = spring(t - GO2 - 0.12, 1.6, 0.68);
      c2.position.set(0, lerp(-8, -2.6, k2), 1); c2.rotation.set((1 - k2) * -1.2, -0.12 + Math.sin(t * 1.2) * 0.05, 0);
      void bar;

      const k3 = spring(t - GO3 + 0.02, 1.5, 0.72);
      p3.root.position.set(lerp(6, 0, k3), lerp(-4, -1.7, k3), lerp(-8, 0.2, k3)); p3.root.rotation.set(-0.06, lerp(2.6, -0.26, k3) + (t - GO3) * 0.2, 0); p3.root.scale.setScalar(1.24);
      // DECIDA. cai inteira, com massa, e empurra o celular.
      const hit = tDe - 0.02;
      const fall = ease(t, hit - 0.3, hit, (u) => u * u * u);
      const sq = squash(-0.32 * Math.max(0, ring(t - hit, 2.6, 7)));
      decida.position.set(0, lerp(13, 4.75, fall), 1.4);
      decida.scale.set(ds * sq[0], ds * sq[1] * 1.15, ds);
      decida.rotation.set(0.06, -0.1 + (t - hit) * 0.05, (1 - fall) * 0.3);
      decida.visible = t > hit - 0.3;
      p3.root.position.y -= 0.35 * Math.max(0, ring(t - hit, 2.2, 6));
      const wv = ease(t, hit, hit + 0.55, settle);
      wave.visible = t > hit && wv < 0.99; wave.scale.setScalar(1 + wv * 7);
      const kp = spring(t - hit - 0.12, 1.8, 0.6);
      pdf.visible = kp > 0.01;
      pdf.position.set(0, -5.05 + (1 - kp) * -4, 2.2); pdf.rotation.y = 0.05; pdf.scale.setScalar(Math.max(0.001, kp));
      void heavy; void smooth;

      const zoom = (g: number) => 5 * Math.exp(-(((t - g - 0.2) / 0.16) ** 2));
      const leaveUp = ease(t, END - 0.28, END + 0.02, leave);
      return {
        pos: [x + track(t, [[T0, 1], [GO2, -0.8, smooth], [GO2 + 0.42, 0.9], [GO3, -0.6, smooth], [GO3 + 0.42, 0.8], [END, -0.5, smooth]]), track(t, [[T0 - 0.05, 9], [T0 + 0.4, 0, settle]]) + leaveUp * 9, GRID + zoom(GO2) + zoom(GO3) + track(t, [[T0, 1], [GO2, -1, smooth], [GO3, -0.8], [hit - 0.1, 0.4, smooth], [END, -1, smooth]])],
        look: [x, track(t, [[T0 - 0.05, 9], [T0 + 0.4, 0, settle]]) + leaveUp * 9, 0],
        roll: 0.02 * ring(t - hit, 5, 8) - 0.05 * Math.exp(-(((t - GO2 - 0.2) / 0.14) ** 2)) - 0.05 * Math.exp(-(((t - GO3 - 0.2) / 0.14) ** 2)),
        lens: 0.18,
      };
    },
  };
}
