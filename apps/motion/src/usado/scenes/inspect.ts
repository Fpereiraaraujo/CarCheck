import { orbit, type Shot } from '../../motion/camera';
import { track } from '../../motion/choreography';
import { lerp, settle, smooth, travel } from '../../motion/easing';
import { CUT } from '../tempo';

/** Câmera e giro do carro comuns às cenas 2 e 3: dentro e fora da lente precisam casar ponto a ponto. */
const A = CUT.reveal, B = CUT.inside, C = CUT.scanner;
export const yawAt = (t: number) => track(t, [[A - 0.7, -0.05], [A + 0.7, -0.62, settle], [B - 0.7, -0.4, smooth], [B + 0.55, -0.95, travel], [B + 1.6, -0.52, smooth], [C, -0.42, smooth]]);
/** Ponto do motor já erguido, para onde a câmera mergulha na cena 3. */
const MOTOR = [2.35, 0.95, 1.35] as const;
export function shotAt(t: number): Shot {
  const near = track(t, [[B + 1.0, 0], [B + 1.6, 1, travel]]);
  const s = orbit(
    [MOTOR[0] * near, lerp(track(t, [[A, 0.9], [B - 0.6, 1.0, smooth], [B + 0.6, 0.4, travel]]), MOTOR[1], near), MOTOR[2] * near],
    track(t, [[A - 0.7, -0.35], [A + 0.8, 0.05, settle], [B - 0.6, -0.06, smooth], [B + 0.5, 0.18, travel], [B + 1.0, 0.1, smooth], [B + 1.6, -0.25, travel], [C - 0.5, 0.35, smooth]]),
    track(t, [[A, 0.05], [A + 0.8, 0.13, settle], [B + 0.5, 0.3, travel], [B + 1.6, 0.2, travel], [C - 0.5, 0.1, smooth]]),
    track(t, [[A - 0.7, 24], [A + 0.7, 32, settle], [B - 0.7, 31, smooth], [B + 0.35, 36, travel], [B + 1.0, 34, smooth], [B + 1.62, 14, travel], [C - 0.5, 12.6, smooth], [C, 4, travel]]),
  );
  return { ...s, roll: track(t, [[A - 0.6, 0.3], [A + 0.6, 0, settle], [B - 0.3, 0], [B + 0.3, -0.05, smooth], [B + 1.6, 0.03, travel], [C - 0.4, 0], [C, 0.35, travel]]), lens: lerp(0.16, 0.05, near) };
}
