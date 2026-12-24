import * as THREE from 'three';
import { buildVehicle } from '../../components/VehicleModel';
import { stagger, track } from '../../motion/choreography';
import { ease, heavy, lerp, settle, smooth, travel } from '../../motion/easing';
import { spring } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import { flat } from '../../theme/materials';
import { lens, mirrored, platform, studio } from '../palco';
import { at, CUT } from '../tempo';
import { shotAt, yawAt } from './inspect';
import { FLOOR, S } from './UsedCarHook';

/** Cena 2, a aparência: por fora o carro perfeito; dentro da lente, o que ele esconde. A lente cresce e vira o quadro. */
export function appearanceReveal(ctx: Ctx, inside: () => FilmScene): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.55 });
  const car = buildVehicle({ look: 'mono', body: '#c4c8d8', line: '#1a1c33' });
  const pivot = new THREE.Group();
  pivot.scale.setScalar(S);
  car.root.position.y = -0.72;
  pivot.add(car.root);
  scene.add(pivot);
  const twin = mirrored(pivot, FLOOR);
  scene.add(twin.holder);
  const disc = platform(scene, FLOOR);

  const bonito = new Type('BONITO', { cut: 'XB', size: 1.5, material: flat(0xf2f4ff) });
  const fora = new Type('POR FORA.', { cut: 'CB', size: 2.2, material: flat(0xf2f4ff) });
  bonito.fit(8.1);
  scene.add(bonito, fora);
  const L = lens(ctx.portal());
  scene.add(L.g);

  const A = CUT.reveal, B = CUT.inside, tB = at(1, 'bonito'), tF = at(1, 'fora'), tN = at(1, 'não'), tCo = at(1, 'conhece'), tTu = at(1, 'tudo');
  return {
    scene, rig, bloom: 0.3,
    portal: () => inside(),
    update(t) {
      const yaw = yawAt(t);
      pivot.rotation.y = yaw;
      car.engine(t * 5, 0, 1);
      car.only((id) => id === 'wheels' || id === 'brakes');
      twin.sync();
      disc.marks.rotation.y = yaw;
      back.violet(0.15, 0.7, 0.6); back.coral(0.95, 0.4, 0.24);

      bonito.position.set(0, 5.95, -3);
      bonito.each((c, n) => { const k = spring(t - tB + 0.1 - stagger(c.i, n, 0.028), 2.2, 0.58); c.o.position.y = (1 - k) * 2.4; c.o.rotation.y = (1 - k) * 1.8; c.o.scale.setScalar(k > 0.01 ? 1 : 0.001); });
      const s = 8.6 / fora.width;
      fora.position.set(0, 3.85, -3);
      fora.scale.set(s, s * 1.12, s);
      fora.each((c, n) => { const k = ease(t, tF - 0.35 + stagger(c.i, n, 0.028), tF + 0.02 + stagger(c.i, n, 0.028), settle); c.o.position.y = -(1 - k) * 2.2; });
      fora.mask(-0.8, 1.2);

      // Percurso da lente: sai da câmera, varre a carroceria, sobe pelas palavras e engole tudo.
      const grow = ease(t, B - 0.62, B, heavy);
      const pull = ease(t, A - 0.6, A + 0.62, settle);
      const r = lerp(lerp(11, 1.95, pull), 15, grow);
      const x = track(t, [[A, 0], [A + 0.62, -2.1, settle], [tN, -1.35, smooth], [tCo + 0.1, 1.95, travel], [tTu + 0.25, -1.1, travel], [B - 0.5, 1.3, travel], [B, 0, smooth]]);
      const y = track(t, [[A, 0.9], [A + 0.62, -0.1, settle], [tN, -0.15], [tCo + 0.1, 0.1, smooth], [tTu + 0.25, 4.6, travel], [B - 0.5, 4.3, smooth], [B, 1, travel]]);
      L.g.position.set(x, y, 5);
      L.g.scale.setScalar(r);
      L.g.rotation.set(0, (1 - grow) * Math.sin(t * 2.1) * 0.1, t * 0.35);
      return shotAt(t);
    },
  };
}
