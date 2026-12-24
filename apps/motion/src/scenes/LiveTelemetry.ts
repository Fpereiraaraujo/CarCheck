import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { cropCard } from '../components/FloatingCards';
import { buildPhone, PHONE } from '../components/PhoneModel';
import { card, mesh } from '../components/shapes';
import { GRID } from '../motion/camera';
import { stagger, track } from '../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, travel } from '../motion/easing';
import { spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { Type } from '../motion/typography';
import { BRAND } from '../theme/colors';
import { backdrop, Rig, shadowFloor } from '../theme/lighting';
import { brandFill, flat } from '../theme/materials';
import type { Ctx } from './context';

const PH = 1.14;

/** Cena 7: o Raio-X encolhe para dentro do celular e os números reais do app saltam da tela; no fim entramos por ela na cena da IA. */
export function liveTelemetry({ envs, assets, portal }: Ctx, before: () => FilmScene, after: () => FilmScene): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.light;
  scene.add(backdrop(0xf6f6f4, 0xcdced1, 0.55));
  const rig = new Rig(scene, { key: 1.7, dome: 1.1, at: [-4, 8, 8], reach: 9 });
  scene.add(shadowFloor(-7.6, 0.3));
  const phone = buildPhone(assets.live[0]!);
  phone.root.scale.setScalar(PH);
  scene.add(phone.root);
  const cover = mesh(phone.root, card(PHONE.sw, PHONE.sh, 0.42), portal(), [0, 0, 0.2], [0, 0, 0], false);

  const W = PHONE.sw * PH;
  const defs = [
    { rect: [0.15, 0.118, 0.85, 0.384], w: 4.4, r: 0.12, to: [0.7, 0.55, 4.4], rot: [-0.05, -0.22, 0.03], d: 0.12 },
    { rect: [0.047, 0.4005, 0.331, 0.508], w: 2.5, r: 0.13, to: [-2.7, -1.9, 3.8], rot: [0, 0.34, -0.05], d: 0.24 },
    { rect: [0.359, 0.4005, 0.642, 0.508], w: 2.5, r: 0.13, to: [0.35, -2.75, 5.2], rot: [0.06, 0.04, 0.02], d: 0.32 },
    { rect: [0.67, 0.4005, 0.951, 0.508], w: 2.3, r: 0.13, to: [2.95, -1.6, 2.6], rot: [0, -0.4, 0.06], d: 0.4 },
  ] as const;
  const cards = defs.map((d) => {
    const c = cropCard(assets.live[0]!, { rect: [...d.rect], radius: d.r }, d.w);
    const edge = mesh(c, card(d.w + 0.07, c.h + 0.07, d.r * d.w + 0.03), flat(0x3b46a8), [0, 0, -0.02], [0, 0, 0], false);
    void edge;
    scene.add(c);
    const u = (d.rect[0] + d.rect[2]) / 2 - 0.5, v = 0.5 - (d.rect[1] + d.rect[3]) / 2;
    return { c, d, home: new THREE.Vector3(u * W, v * PHONE.sh * PH, 0.3), k0: ((d.rect[2] - d.rect[0]) * W) / d.w };
  });

  // Gráfico que se desenha atravessando a composição.
  const wave = new THREE.CatmullRomCurve3(Array.from({ length: 26 }, (_, i) => new THREE.Vector3(-7 + i * 0.56, -4.1 + Math.sin(i * 1.15) * 0.45 + Math.sin(i * 0.43) * 0.75, 1.6 - i * 0.09)));
  const line = mesh(scene, new THREE.TubeGeometry(wave, 260, 0.075, 10), brandFill(BRAND.indigo, BRAND.coral, -4, 4));
  const head = mesh(scene, new THREE.SphereGeometry(0.2, 24, 16), flat(BRAND.coral));
  const total = (line.geometry as THREE.TubeGeometry).index!.count;

  const ink = 0x0a0a0c;
  const em = new Type('EM TEMPO', { cut: 'CB', size: 2.4, material: flat(ink) });
  const real = new Type('REAL.', { cut: 'XB', size: 2.4, material: flat(ink) });
  scene.add(em, real);

  const T0 = CUT.live, tInf = at(9, 'informações'), tEm = at(9, 'em'), tReal = at(9, 'real'), END = CUT.ai;

  return {
    scene, rig, bloom: 0.1,
    portal: (t) => (t < tInf + 0.2 ? before() : t > END - 0.56 ? after() : null),
    update(t) {
      const back = ease(t, T0 - 0.02, T0 + 0.62, heavy);
      const frame = assets.live[Math.min(39, Math.max(0, Math.floor((t - T0) * 16)))]!;
      phone.show(frame);
      // A tela do Raio-X sobe e dá lugar ao Ao vivo.
      const wipe = ease(t, T0 + 0.42, T0 + 0.8, travel);
      cover.visible = wipe < 0.995;
      cover.scale.y = Math.max(0.001, 1 - wipe); cover.position.y = (wipe * PHONE.sh) / 2;
      const open = ease(t, END - 0.54, END - 0.26, travel);
      if (open > 0) { cover.visible = true; cover.scale.y = Math.max(0.001, open); cover.position.y = (-(1 - open) * PHONE.sh) / 2; }

      const rush = ease(t, END - 0.42, END + 0.02, leave);
      phone.root.rotation.set(lerp(0, -0.2, back) * (1 - rush), lerp(lerp(0, 0.34, back) + Math.sin(t * 1.6) * 0.05, 0.05, rush), lerp(0, -0.05, back) * (1 - rush));
      phone.root.position.set(lerp(lerp(0, -0.1, back), 1.5, rush), lerp(lerp(0, -0.25, back) + Math.sin(t * 2) * 0.08, 0.38, rush), rush * 28.2);

      cards.forEach(({ c, d, home, k0 }, i) => {
        const a = T0 + 0.66 + d.d;
        const k = spring(t - a, 1.6, 0.66);
        const h = home.clone().applyEuler(phone.root.rotation).add(phone.root.position);
        const away = ease(t, END - 0.46 + i * 0.02, END - 0.12 + i * 0.02, leave);
        c.visible = t > a && away < 0.99;
        c.show(frame);
        c.position.set(lerp(h.x, d.to[0], k) + away * (d.to[0] >= 0 ? 9 : -9), lerp(h.y, d.to[1], k) + Math.sin(t * 2.1 + i * 1.7) * 0.1 + away * 3, lerp(h.z, d.to[2], k) + Math.sin(Math.PI * Math.min(1, k)) * 1.4);
        c.rotation.set(lerp(phone.root.rotation.x, d.rot[0], k), lerp(phone.root.rotation.y, d.rot[1], k) + Math.sin(t * 1.7 + i) * 0.05, lerp(phone.root.rotation.z, d.rot[2], k));
        c.scale.setScalar(lerp(k0, 1, k));
      });

      const dr = ease(t, tInf - 0.1, tReal + 0.35, smooth);
      line.geometry.setDrawRange(0, Math.floor((dr * total) / 60) * 60);
      const gone = ease(t, END - 0.4, END - 0.1, leave);
      line.visible = dr > 0.01; line.position.x = gone * 14;
      head.visible = dr > 0.01 && dr < 0.995; head.position.copy(wave.getPointAt(Math.max(0.0001, dr))); head.position.x += gone * 14;

      const out = ease(t, END - 0.42, END - 0.14, leave);
      const s = 8.6 / em.width;
      em.position.set(0, 5.75, -2.4);
      em.scale.set(s, s * 1.35, 1);
      em.each((c, n) => { const k = ease(t, tEm - 0.06 + stagger(c.i, n, 0.03), tEm + 0.32 + stagger(c.i, n, 0.03), settle); c.o.position.y = (1 - k) * -3.2 + out * 4; });
      em.mask(-1.1, 1.1);
      const rk = spring(t - tReal + 0.1, 1.9, 0.52);
      real.position.set(0, -4.75, 2.2);
      real.scale.setScalar(Math.max(0.001, (7.6 / real.width) * lerp(2.6, 1, Math.min(1.08, rk)) * (rk > 0.01 ? 1 : 0)));
      real.rotation.x = (1 - rk) * 0.9 - out * 1.5;
      real.visible = rk > 0.01 && out < 0.98;

      // Começa colada na tela do aparelho: o corte some dentro do celular.
      const z0 = (PHONE.sw * PH) / (2 * Math.tan((14 * Math.PI) / 180) * (9 / 16)) - 0.35;
      return {
        pos: [track(t, [[T0, 0], [T0 + 0.9, -2.2, travel], [END, 1.6, smooth]]), track(t, [[T0, 0], [T0 + 0.9, -0.8, travel], [END, 0.4]]), lerp(z0, track(t, [[T0 + 0.6, GRID + 1], [END, GRID - 1.5, smooth]]), back)],
        look: [0, 0, 0],
        roll: track(t, [[T0, 0], [T0 + 0.5, -0.07, travel], [T0 + 1.2, 0, settle]]),
        lens: 0.3 * back * (1 - ease(t, END - 0.5, END - 0.2)),
        focus: undefined,
      };
    },
  };
}
