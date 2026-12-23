import * as THREE from 'three';
import { BRAND, MONO } from './colors';

type P = THREE.MeshPhysicalMaterialParameters;
const phys = (p: P) => new THREE.MeshPhysicalMaterial(p);

export const chrome = (p: P = {}) => phys({ color: 0xe9eaec, metalness: 1, roughness: 0.09, ...p });
export const steel = (p: P = {}) => phys({ color: 0xb9bcc2, metalness: 1, roughness: 0.27, ...p });
export const graphite = (p: P = {}) => phys({ color: 0x3a3b40, metalness: 0.85, roughness: 0.36, ...p });
export const matte = (p: P = {}) => phys({ color: 0x17181a, metalness: 0, roughness: 0.62, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x777a80), ...p });
/** Branco acetinado das letras 3D: lê bem no preto e ainda mostra volume. */
export const porcelain = (p: P = {}) => phys({ color: 0xf4f4f1, metalness: 0, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2, ...p });
export const gloss = (p: P = {}) => phys({ color: 0x08080a, metalness: 0, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, ...p });
export const glass = (p: P = {}) => phys({ color: 0xc8ccd2, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide, ...p });
export const gold = (p: P = {}) => phys({ color: 0xd8b878, metalness: 1, roughness: 0.24, ...p });
export const light = (color: number, power = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
export const flat = (color: number = MONO.ink) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

/** Preenchimento da marca: coral para laranja (ou índigo para violeta) no eixo x do mundo. */
export function brandFill(from: number = BRAND.coral, to: number = BRAND.orange, x0 = -4, x1 = 4) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.cA = { value: new THREE.Color(from) };
    s.uniforms.cB = { value: new THREE.Color(to) };
    s.uniforms.xr = { value: new THREE.Vector2(x0, x1) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float wx;').replace('#include <project_vertex>', '#include <project_vertex>\nwx = (modelMatrix * vec4(transformed, 1.0)).x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float wx; uniform vec3 cA; uniform vec3 cB; uniform vec2 xr;').replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(cA, cB, smoothstep(xr.x, xr.y, wx));');
  };
  m.customProgramCacheKey = () => 'brandFill';
  return m;
}

/** Janela para outra cena: mostra, nos mesmos pixels, o que a outra câmera está vendo. */
export function portalMaterial(portal: { value: THREE.Texture | null }, size: { value: THREE.Vector2 }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: portal, size },
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform vec2 size; void main(){ gl_FragColor = vec4(texture2D(map, gl_FragCoord.xy / size).rgb, 1.0); }',
  });
}
