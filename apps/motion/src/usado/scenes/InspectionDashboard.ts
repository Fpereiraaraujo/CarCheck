import * as THREE from 'three';
import { cropCard } from '../../components/FloatingCards';
import { buildPhone } from '../../components/PhoneModel';
import { mesh } from '../../components/shapes';
import { GRID } from '../../motion/camera';
import { stagger, track } from '../../motion/choreography';
import { ease, leave, lerp, settle, smooth, travel } from '../../motion/easing';
import { spring } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import { brandFill, flat } from '../../theme/materials';
import { studio, U } from '../palco';
import { at, CUT, end } from '../tempo';
import { phonePose } from './phonePose';

/** Cena 5, a descoberta: a tela Ao vivo anda, solta os cartões reais e o gráfico se desenha atrás. */
export function inspectionDashboard(ctx: Ctx): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.5 });
  const { tex, live } = ctx.assets;
  const phone = buildPhone(live[0]!);
  scene.add(phone.root);

  const mais = new Type('MAIS', { cut: 'XM', size: 1, tracking: 0.02, material: flat(0xf2f4ff) });
  const info = new Type('INFORMAÇÃO.', { cut: 'CT', to: 'CB', size: 2.4, material: brandFill(U.coral, U.orange, -4, 4) });
  scene.add(mais, info);

  const cards = [
    { c: cropCard(tex.diag!, { rect: [0.046, 0.074, 0.957, 0.205], radius: 0.05 }, 6.7), at: [0.1, 0.9, 2.2], ry: 0.1, side: 1, d: 0 },
    { c: cropCard(live[0]!, { rect: [0.15, 0.118, 0.85, 0.384], radius: 0.05 }, 4.3), at: [-1.45, -2.35, 1.2], ry: 0.26, side: -1, d: 0.32 },
    { c: cropCard(tex.diag!, { rect: [0.046, 0.29, 0.957, 0.571], radius: 0.05 }, 5.1), at: [1.0, -4.2, 2.6], ry: -0.18, side: 1, d: 0.62 },
  ] as const;
  for (const k of cards) scene.add(k.c);

  // Curva de rotação desenhada ao fundo (demonstrativa).
  const pts = Array.from({ length: 40 }, (_, i) => new THREE.Vector3(-7 + i * 0.36, 1.6 * Math.exp(-((i - 13) ** 2) / 14) + 2.5 * Math.exp(-((i - 25) ** 2) / 20) + 0.12 * Math.sin(i * 1.9), 0));
  const SEG = 400, RAD = 8;
  const chart = mesh(scene, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG, 0.06, RAD), brandFill(U.violet, U.coral, -6, 6), [0, 0.2, -6], [0, 0, 0], false);
  const total = SEG * RAD * 6;

  const B = CUT.board, tDa = at(3, 'dados'), tVe = at(3, 'veículo'), tEnd = end(3), END = CUT.ai;
  const POP = tDa + 0.15;
  return {
    scene, rig, bloom: 0.25,
    update(t) {
      back.violet(0.2, 0.75, 0.55); back.coral(0.9 - (t - B) * 0.05, 0.25, 0.26);
      phonePose(phone.root, t);
      const f = live[Math.max(0, Math.floor((t - B) * 11)) % live.length]!;
      phone.show(f); cards[1].c.show(f);
      phone.dim(lerp(1, 0.55, ease(t, POP + 0.1, POP + 0.8)));

      const dive = ease(t, END - 0.42, END + 0.05, travel);
      cards.forEach(({ c, at: p, ry, side, d }, i) => {
        const k = spring(t - POP - d, 1.55, 0.68);
        // Saem de dentro da tela, viram no ar e pousam em profundidades diferentes.
        const go = i === 2 ? 0 : ease(t, END - 0.42 + i * 0.05, END - 0.05 + i * 0.03, leave);
        c.visible = k > 0.01 && go < 0.99;
        c.position.set(lerp(phone.root.position.x, p[0], k) + go * side * -9, lerp(phone.root.position.y, p[1], k) + Math.sin(t * 1.5 + i * 2) * 0.06, lerp(phone.root.position.z + 0.3, p[2], k) + go * 6);
        c.rotation.set((1 - k) * -0.6, ry + (1 - k) * side * 2.2 + Math.sin(t * 0.9 + i) * 0.05, (1 - k) * 0.3 * side);
        c.scale.setScalar(Math.max(0.001, lerp(0.35, 1, k)));
      });

      chart.geometry.setDrawRange(0, Math.floor(total * ease(t, POP + 0.1, tEnd + 0.7, smooth) / 48) * 48);
      chart.position.y = 0.4;

      const M0 = tVe + 0.05;
      const out = ease(t, END - 0.4, END - 0.08, leave);
      mais.position.set(0, 6.15, 0); mais.scale.setScalar(1.05);
      mais.each((c, n) => { const k = ease(t, M0 + stagger(c.i, n, 0.03), M0 + 0.35 + stagger(c.i, n, 0.03), settle); c.o.position.y = -(1 - k) * 1.3 + out * 1.4; });
      mais.mask(-0.5, 0.6);
      // INFORMAÇÃO. abre do centro, como um leque.
      info.setWeight(ease(t, M0 + 0.15, M0 + 0.65, travel));
      const s = 7.9 / info.width;
      info.position.set(0, 4.35, 0); info.scale.set(s, s * 1.25, s);
      info.each((c, n) => { const k = spring(t - M0 - 0.15 - stagger(c.i, n, 0.03, 'center'), 2.1, 0.58); c.o.position.x = c.x * lerp(0.1, 1, k); c.o.position.y = out * 5; c.o.rotation.y = (1 - k) * 1.5 * (c.x < 0 ? 1 : -1); c.o.scale.setScalar(k > 0.01 && out < 0.98 ? Math.max(0.001, Math.min(1.06, k)) : 0.001); });

      // Mergulho na linha do motor, onde está o código.
      const row = cards[2].c.position;
      return {
        pos: [lerp(track(t, [[B, 0], [POP, -0.6, smooth], [POP + 0.8, 1.5, travel], [END - 0.4, -0.6, smooth]]), row.x - 1.2, dive), lerp(track(t, [[B, 0], [POP + 0.8, 0.5, smooth]]), row.y + 1.0, dive), lerp(track(t, [[B, GRID], [B + 0.7, GRID - 3.5, smooth], [POP + 0.7, GRID + 0.6, travel], [END - 0.4, GRID - 1.2, smooth]]), row.z + 3.2, dive)],
        look: [lerp(0, row.x - 0.8, dive), lerp(0, row.y + 1.0, dive), 0],
        lens: 0.2 * (1 - dive),
      };
    },
  };
}
