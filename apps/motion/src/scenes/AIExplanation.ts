import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { cropCard } from '../components/FloatingCards';
import { buildPhone } from '../components/PhoneModel';
import { mesh } from '../components/shapes';
import { GRID } from '../motion/camera';
import { rand, track } from '../motion/choreography';
import { clamp, ease, heavy, leave, lerp, settle, smooth, span, travel } from '../motion/easing';
import { spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { labelGeometry, Type } from '../motion/typography';
import { BRAND } from '../theme/colors';
import marca from '../theme/marca.json';
import { backdrop, Rig } from '../theme/lighting';
import { brandFill, flat } from '../theme/materials';
import type { Ctx } from './context';

const SOUP = 'P0301430103017E841050C48D7EP030143018F0A7E803410C0D3F9';

/** Cena 8: letras soltas de um código se arrumam e viram a explicação que o app mostra. */
export function aiExplanation({ envs, assets }: Ctx): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.brand;
  scene.add(backdrop(0x14152b, 0x030308, 0.5));
  const rig = new Rig(scene, { key: 2, dome: 0.8, at: [-3, 7, 8], reach: 9 });

  const white = 0xf4f4f2;
  const big = new Type('ENTENDA.', { cut: 'CB', size: 3, material: flat(white) });
  scene.add(big);
  const soup = [...SOUP].map((c, i) => mesh(scene, labelGeometry(c, (['NB', 'XT', 'CB', 'XM'] as const)[i % 4]!), flat([0xf4f4f2, 0x8b8d94, 0x55575f][i % 3]!), [0, 0, 0], [0, 0, 0], false));
  const code = new Type('P0301', { cut: 'XB', size: 1.5, material: flat(BRAND.amber) });
  const says = new Type('Falha de combustão no cilindro 1', { cut: 'NM', size: 0.72, material: flat(white) });
  says.fit(7.6);
  scene.add(code, says);

  const phone = buildPhone(assets.tex.falha!);
  phone.root.scale.setScalar(1.22);
  scene.add(phone.root);
  const cards = ([
    { tex: 'falha', rect: [0.045, 0.349, 0.955, 0.511], w: 7.2, y: 0.1, up: 1.95, x: -0.3, ry: 0.16 },
    { tex: 'falha2', rect: [0.045, 0.137, 0.955, 0.396], w: 7.2, y: -1.95, up: 0, x: 0.3, ry: -0.14 },
  ] as const).map((d) => {
    const c = cropCard(assets.tex[d.tex]!, { rect: [...d.rect], radius: 0.045 }, d.w);
    scene.add(c);
    return { c, d };
  });
  const header = new Type(`${marca.nome.toUpperCase()} AI`, { cut: 'MI', size: 0.8, material: brandFill(BRAND.indigo, BRAND.coral, -3, 3) });
  header.fit(6.4);
  const hs = header.scale.x;
  scene.add(header);

  const T0 = CUT.ai, tEnt = at(10, 'entenda'), tPos = at(10, 'possíveis'), tFal = at(10, 'falhas'), tInt = at(10, 'inteligência'), tArt = at(10, 'artificial'), END = CUT.closing;

  return {
    scene, rig, bloom: 0.25,
    update(t) {
      // Sopa de caracteres que é sugada para formar a palavra.
      const suck = (i: number) => ease(t, tEnt - 0.05 + rand(i, 1) * 0.12, tEnt + 0.26 + rand(i, 1) * 0.16, heavy);
      const s = 8.5 / big.width;
      const lift = ease(t, tPos - 0.1, tPos + 0.32, travel);
      const lift2 = ease(t, tInt - 0.22, tInt + 0.2, travel);
      const out = ease(t, END - 0.34, END, leave);
      soup.forEach((m, i) => {
        const k = suck(i);
        const target = big.chars[i % big.chars.length]!;
        const a = rand(i, 2) * 6.28 + (t - T0) * (0.8 + rand(i, 3));
        const r = 1.2 + rand(i, 4) * 4.4;
        const inn = clamp((t - T0 + 0.5) * 3);
        m.position.set(lerp(Math.cos(a) * r, target.x * s, k), lerp(Math.sin(a) * r * 1.35 + 0.4, 0.4, k), lerp((rand(i, 5) - 0.5) * 13, 0, k));
        m.rotation.set((1 - k) * Math.sin(t * 2 + i), (1 - k) * Math.cos(t * 1.7 + i), (1 - k) * (rand(i, 6) - 0.5) * 3);
        m.scale.setScalar(Math.max(0.001, inn * (0.45 + rand(i, 7) * 0.6) * (1 - k * 0.6)));
        m.visible = k < 0.97;
      });
      const bk = spring(t - tEnt - 0.2, 2, 0.55);
      big.position.set(0, lerp(lerp(0.4, 5.6, lift), 5.8, lift2) + out * 6, 0);
      big.scale.set(s * lerp(1, 0.86, lift), Math.max(0.0001, s * lerp(1.9, 1.05, lift) * bk), 1);
      big.visible = bk > 0.01;

      // O código encontra a tradução.
      const ck = spring(t - tPos - 0.02, 2.1, 0.55);
      const sw = ease(t, tFal - 0.1, tFal + 0.25, travel);
      const co = ease(t, tInt - 0.25, tInt + 0.1, leave);
      code.position.set(0, lerp(0.6, 3.55, sw) + co * 3, 0.5);
      code.scale.setScalar(Math.max(0.001, ck * lerp(1.12, 0.8, sw) * (1 - co)));
      code.visible = ck > 0.01 && co < 0.99;
      says.position.set(0, 2.3 + co * 3, 0.5);
      says.each((c, n) => {
        const k = span(t, tFal - 0.02 + (c.i / n) * 0.3, tFal + 0.2 + (c.i / n) * 0.3);
        const e = settle(k);
        c.o.position.y = (1 - e) * 1.5; c.o.position.x = c.x * lerp(0.2, 1, e); c.o.rotation.z = (1 - e) * (rand(c.i, 8) - 0.5) * 4;
        c.o.scale.setScalar(k > 0 ? Math.max(0.001, e * (1 - co)) : 0.001);
      });

      const pk = spring(t - tPos - 0.1, 1.2, 0.75);
      phone.show(t > tInt ? assets.tex.ia! : assets.tex.falha!);
      phone.root.position.set(lerp(6, 0.4, pk), lerp(-12, -3.1, pk) - out * 9, lerp(-2, -4.6, pk));
      phone.root.rotation.set(-0.12, lerp(-1.9, 0.26, pk) + (t > tInt - 0.35 ? ease(t, tInt - 0.35, tInt + 0.35, heavy) * Math.PI * 2 : 0) - (t - tPos) * 0.08, 0.04);
      phone.root.scale.setScalar(1.22);
      phone.dim(0.8);

      // Cartões reais da tela da falha: significado e causas.
      const times = [tFal + 0.18, tInt + 0.1];
      cards.forEach(({ c, d }, i) => {
        const k = spring(t - times[i]!, 1.7, 0.7);
        const o = ease(t, END - 0.4 + i * 0.04, END - 0.06 + i * 0.03, leave);
        c.visible = t > times[i]! && o < 0.99;
        c.position.set(lerp(i % 2 ? 7 : -7, d.x, k) + o * (i % 2 ? 10 : -10), d.y + lift2 * d.up + Math.sin(t * 1.8 + i * 2) * 0.05, lerp(6, 1.2 + i * 0.35, k));
        c.rotation.set(0, lerp(i % 2 ? -1.4 : 1.4, d.ry, k), (1 - k) * (i % 2 ? 0.3 : -0.3));
      });
      const hk = spring(t - tInt - 0.02, 2, 0.6);
      header.position.set(0, 4.22 + out * 6, 1.5); header.scale.setScalar(Math.max(0.001, hk * hs)); header.visible = hk > 0.01;
      header.rotation.x = (1 - hk) * 1.4;
      void tArt; void smooth;
      return {
        pos: [track(t, [[T0, 2.4], [tEnt + 0.4, 0, settle], [tInt, -1.1, smooth], [END, 1.1, smooth]]), track(t, [[T0, -1], [tEnt + 0.4, 0, settle]]), track(t, [[T0, 21], [tEnt + 0.45, GRID, settle], [END, GRID - 1.6, smooth]])],
        look: [0, 0, 0],
        roll: track(t, [[T0, 0.35], [tEnt + 0.4, 0, settle]]),
        lens: track(t, [[T0, 0.6], [tEnt + 0.4, 0.15, settle]]),
      };
    },
  };
}
