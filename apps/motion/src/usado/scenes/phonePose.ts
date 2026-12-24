import type * as THREE from 'three';
import { track } from '../../motion/choreography';
import { settle, smooth, travel } from '../../motion/easing';
import { CUT, HIT } from '../tempo';

/** O celular entra no fim da cena do scanner e atravessa o corte sem mudar de lugar. */
export function phonePose(o: THREE.Object3D, t: number) {
  const a = HIT.plug + 0.25, b = CUT.board;
  o.position.set(
    track(t, [[a, 3.2], [b + 0.25, 0, settle]]),
    track(t, [[a, -13], [b + 0.2, -1.1, settle], [b + 1.2, -1.25, smooth], [b + 1.9, -0.7, travel]]),
    track(t, [[a, 5], [b + 0.2, 1.5, settle], [b + 0.75, 0.6, smooth], [b + 1.5, -3.2, travel]]),
  );
  o.rotation.set(track(t, [[a, -0.7], [b + 0.4, -0.04, settle]]), track(t, [[a, -5.6], [b + 0.35, 0.2, settle], [b + 1.2, -0.16, smooth], [b + 4, 0.22, smooth]]), track(t, [[a, 0.5], [b + 0.3, 0.02, settle]]));
  o.scale.setScalar(1.3);
}
