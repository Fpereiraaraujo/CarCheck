import * as THREE from 'three';
import { cropCard } from '../../components/FloatingCards';
import { mesh } from '../../components/shapes';
import { buildVehicle, ENGINE, ENGINE_AT } from '../../components/VehicleModel';
import { GRID } from '../../motion/camera';
import { rand, track } from '../../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, span, travel } from '../../motion/easing';
import { spring } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { labelGeometry, Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import marca from '../../theme/marca.json';
import { brandFill, flat, light } from '../../theme/materials';
import { studio, U } from '../palco';
import { at, CUT, end } from '../tempo';

const SOUP = 'P0301430103017E841050C48D7EP030143018F0A7E803410C0D3F9P0301';

/** Cena 6, RaioX AI: a fita de códigos vira uma palavra, a região da falha aparece e o app explica em cartões. */
export function aiExplanation(ctx: Ctx): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.7, rig: { key: 3.2 } });
  const { tex } = ctx.assets;
  const big = new Type('ENTENDA.', { cut: 'XB', size: 2, material: flat(0xf2f4ff) });
  scene.add(big);
  const soup = [...SOUP].map((c, i) => mesh(scene, labelGeometry(c, (['NB', 'XT', 'CB', 'XM'] as const)[i % 4]!), flat([U.ice, U.mist, 0x5a60c8, U.coral][i % 4]!), [0, 0, 0], [0, 0, 0], false));
  const code = new Type('P0301', { cut: 'XB', size: 1.6, material: flat(U.amber) });
  scene.add(code);

  const car = buildVehicle({ look: 'brand' });
  car.lower.visible = car.upper.visible = false;
  const motor = new THREE.Group();
  car.root.position.set(-ENGINE_AT[0], -ENGINE_AT[1], -ENGINE_AT[2]);
  motor.add(car.root);
  scene.add(motor);
  const amber = new THREE.Color(U.amber);
  const spot = new Set<THREE.MeshStandardMaterial>();
  for (const id of ['cyl1', 'inj1']) for (const m of car.parts.get(id)!.materials) if (m.material instanceof THREE.MeshStandardMaterial) spot.add(m.material);
  const was = new Map([...spot].map((m) => [m, m.color.clone()] as const));
  const halos = [0, 1].map(() => mesh(scene, new THREE.TorusGeometry(1, 0.025, 10, 90), light(U.amber, 1.4), [0, 0, 0], [0, 0, 0], false));

  const header = new Type(marca.ia.toUpperCase(), { cut: 'MI', size: 0.8, material: brandFill(U.violet, U.coral, -3, 3) });
  header.fit(5.6);
  const hs = header.scale.x;
  scene.add(header);
  const cards = [
    { c: cropCard(tex.falha!, { rect: [0.047, 0.3915, 0.951, 0.602], radius: 0.045 }, 6.9), y: 1.95, x: -0.15, ry: 0.12 },
    { c: cropCard(tex.falha2!, { rect: [0.047, 0.268, 0.951, 0.5355], radius: 0.045 }, 6.9), y: -2.0, x: 0.2, ry: -0.1 },
  ];
  for (const k of cards) scene.add(k.c);

  const T0 = CUT.ai, tEn = at(4, 'entende'), tMe = at(4, 'merece'), tAt = at(4, 'atenção'), tIn = at(4, 'inteligência'), tAr = at(4, 'artificial'), END = CUT.decide;
  const V = new THREE.Vector3();
  return {
    scene, rig, bloom: 0.35,
    update(t) {
      back.violet(0.5, 0.65, 0.6 + 0.2 * ease(t, tIn - 0.2, tIn + 0.4)); back.coral(0.85, 0.2, 0.22);
      const s = 7.3 / big.width;
      // Fita helicoidal de códigos que é puxada, letra por letra, para dentro da palavra.
      soup.forEach((m, i) => {
        const k = ease(t, tEn - 0.12 + rand(i, 1) * 0.14, tEn + 0.2 + rand(i, 1) * 0.16, heavy);
        const a = i * 0.42 + (t - T0) * 3.2, y = (i / SOUP.length - 0.5) * 17;
        const goal = big.chars[i % big.chars.length]!;
        m.position.set(lerp(Math.sin(a) * 3.3, goal.x * s, k), lerp(y + (t - T0) * 2, 4.75, k), lerp(Math.cos(a) * 3.3 + 2, 0.4, k));
        m.rotation.set(0, (1 - k) * a, 0);
        m.scale.setScalar(Math.max(0.001, 0.62 * (1 - k * 0.5) * ease(t, T0 - 0.3, T0 + 0.05)));
        m.visible = k < 0.97;
      });
      const up = ease(t, tIn - 0.35, tIn + 0.05, leave);
      const bk = spring(t - tEn - 0.14, 2.2, 0.55);
      big.position.set(0, 4.75 + up * 4, 0.4);
      big.scale.set(s, Math.max(0.0001, s * 1.1 * bk), 1);
      big.visible = bk > 0.01 && up < 0.99;

      // Motor do Raio-X com a região do código em destaque, depois recua e dá lugar à explicação.
      const show = spring(t - tMe + 0.42, 1.4, 0.7), rec = ease(t, tIn - 0.25, tIn + 0.35, travel);
      car.engine(t * 5, 0.16 * ease(t, tMe, tAt, smooth) * (1 - rec), 1);
      car.only((id) => ENGINE.has(id));
      motor.scale.setScalar(Math.max(0.001, show * lerp(8.2, 5.4, rec)));
      motor.position.set(0, lerp(-0.3, -0.4, rec), lerp(0, -9, rec));
      motor.rotation.set(0.28, track(t, [[tMe - 0.3, -1.9], [tAt, 0.35, settle], [END, 1.5, smooth]]), 0);
      const mark = ease(t, tMe + 0.1, tAt, smooth);
      for (const m of spot) { m.color.copy(was.get(m)!).lerp(amber, mark); m.emissive.copy(amber).multiplyScalar(mark * (0.9 + 0.35 * Math.sin(t * 9))); }
      const c1 = car.parts.get('cyl1')!;
      c1.group.updateWorldMatrix(true, false);
      V.copy(c1.anchor).applyMatrix4(c1.group.matrixWorld);
      halos.forEach((h, i) => { const w = (t * 1.2 + i * 0.5) % 1; h.visible = mark > 0.05 && rec < 0.4; h.position.copy(V); h.position.z += 0.6; h.scale.setScalar(0.4 + w * 1.5); const m = h.material as THREE.MeshBasicMaterial; m.transparent = true; m.opacity = (1 - w) * mark; });

      const ck = spring(t - tAt + 0.06, 2.2, 0.55), co = ease(t, tIn - 0.3, tIn + 0.02, leave);
      code.position.set(0, -4.0 - co * 4, 2.5);
      code.each((c, n) => { const k = spring(t - tAt + 0.1 - c.i * 0.03, 2.3, 0.55); c.o.rotation.y = (1 - k) * 3; c.o.scale.setScalar(Math.max(0.001, k * (1 - co))); void n; });
      code.visible = ck > 0.01 && co < 0.99;

      // Dobradiças: o segundo cartão se desdobra da base do primeiro.
      const out = ease(t, END - 0.3, END + 0.02, leave);
      cards.forEach(({ c, x, y, ry }, i) => {
        const a = [tIn - 0.12, tAr - 0.1][i]!;
        const k = spring(t - a, 1.7, 0.68);
        c.visible = k > 0.01 && out < 0.995;
        const fold = (1 - k) * (i ? -1.55 : 1.3);
        c.position.set(x, y + (i ? (c.h / 2) * (1 - Math.cos(fold)) : (1 - k) * -7) + out * 16, 1.4 + i * 0.5 + (i ? Math.sin(-fold) * c.h * 0.4 : 0));
        c.rotation.set(fold, ry * (1 + Math.sin(t * 1.3 + i) * 0.35), 0);
        c.scale.setScalar(i ? 1 : Math.max(0.001, Math.min(1.02, lerp(0.5, 1, k))));
      });
      const hk = spring(t - tIn - 0.02, 2, 0.6);
      header.position.set(0, 5.25 + out * 14, 1.2); header.scale.setScalar(Math.max(0.001, hk * hs)); header.visible = hk > 0.01;
      header.rotation.x = (1 - hk) * 1.5;
      void span; void end;
      return {
        pos: [track(t, [[T0 - 0.05, 0], [tMe, 1.8, smooth], [tIn, -1.6, smooth], [END - 0.3, 0.9, smooth]]), track(t, [[T0, -1], [tMe, 0, smooth], [END - 0.3, 0.3, smooth], [END, -9, leave]]), track(t, [[T0 - 0.05, 12], [tEn + 0.4, GRID, settle], [tAt, GRID - 3, smooth], [tIn + 0.3, GRID, travel], [END - 0.3, GRID - 1.5, smooth]])],
        look: [0, track(t, [[END - 0.3, 0], [END, -9, leave]]), 0],
        roll: track(t, [[T0 - 0.05, 0.4], [tEn + 0.35, 0, settle]]),
        lens: track(t, [[T0, 0.5], [tEn + 0.4, 0.16, settle]]),
      };
    },
  };
}
