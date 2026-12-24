import * as THREE from 'three';
import { card } from './shapes';

/** Recorte da tela real: `rect` = [esquerda, topo, direita, base], de 0 a 1. */
export interface Crop { rect: [number, number, number, number]; radius?: number }
const SCREEN = 2340 / 1080;

/** Cartão recortado de uma captura do app; a textura pode trocar a cada quadro. */
export function cropCard(tex: THREE.Texture, { rect: [l, t, r, b], radius = 0.09 }: Crop, width: number) {
  const h = (width * (b - t) * SCREEN) / (r - l);
  const geo = card(width, h, radius * width);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, l + (r - l) * uv.getX(i), 1 - t - (b - t) * (1 - uv.getY(i)));
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const o = new THREE.Mesh(geo, mat);
  o.castShadow = true;
  return Object.assign(o, { h, w: width, show(n: THREE.Texture) { if (mat.map !== n) { mat.map = n; mat.needsUpdate = true; } } });
}
