import * as THREE from 'three';

/** O que a câmera faz num instante. `focus` é a distância em foco; `lens`, o raio da lente (0 = tudo nítido). */
export interface Shot {
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
  roll?: number;
  focus?: number;
  lens?: number;
}

/** Distância em que o quadro mede 9 × 16 unidades com a lente padrão: o tipo é desenhado nessa grade. */
export const FOV = 28;
export const GRID = 8 / Math.tan((FOV * Math.PI) / 360);

export function orbit(look: [number, number, number], yaw: number, pitch: number, dist: number, rest: Partial<Shot> = {}): Shot {
  return { look, pos: [look[0] + Math.sin(yaw) * Math.cos(pitch) * dist, look[1] + Math.sin(pitch) * dist, look[2] + Math.cos(yaw) * Math.cos(pitch) * dist], ...rest };
}

/** Coloca a câmera, com o deslocamento de subpixel e de lente da amostra. */
export function aim(cam: THREE.PerspectiveCamera, s: Shot, w: number, h: number, jitter: [number, number], lens: [number, number]) {
  cam.fov = s.fov ?? FOV;
  cam.aspect = w / h;
  cam.position.set(...s.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(...s.look);
  if (s.roll) cam.rotateZ(s.roll);
  const r = s.lens ?? 0;
  const d = s.focus ?? new THREE.Vector3(...s.pos).distanceTo(new THREE.Vector3(...s.look));
  const lx = lens[0] * r;
  const ly = lens[1] * r;
  cam.translateX(lx);
  cam.translateY(ly);
  // O plano em foco fica parado na tela enquanto a lente anda.
  const px = h / 2 / Math.tan((cam.fov * Math.PI) / 360) / d;
  cam.setViewOffset(w, h, jitter[0] - lx * px, jitter[1] + ly * px, w, h);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}
