import * as THREE from 'three';
import { halton } from '../motion/choreography';

const panel = (s: THREE.Scene, power: number, w: number, h: number, at: [number, number, number], color = 0xffffff) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
  m.position.set(...at);
  m.lookAt(0, 0, 0);
  s.add(m);
};

export interface Envs { dark: THREE.Texture; light: THREE.Texture; brand: THREE.Texture }

/** Três estúdios de verdade, com caixas de luz e bandeiras pretas: é o que aparece refletido no metal. */
export function buildEnvs(r: THREE.WebGLRenderer): Envs {
  const pm = new THREE.PMREMGenerator(r);
  const make = (bg: number, f: (s: THREE.Scene) => void, blur = 0.015) => {
    const s = new THREE.Scene();
    s.background = new THREE.Color(bg);
    f(s);
    return pm.fromScene(s, blur, 0.1, 100, { size: 512 } as never).texture;
  };
  return {
    dark: make(0x060607, (s) => {
      panel(s, 7, 9, 2.2, [0, 7, 1.5]);
      panel(s, 9, 0.7, 8, [-7, 1, 2]);
      panel(s, 5, 1.6, 7, [7, 1.5, -1]);
      panel(s, 2.2, 7, 0.5, [0, 1, 8]);
      panel(s, 3.5, 6, 0.6, [0, 2.4, -8]);
      panel(s, 0.35, 12, 12, [0, -8, 0]);
    }),
    light: make(0xd9dadc, (s) => {
      panel(s, 4.2, 11, 5, [0, 8, 0]);
      panel(s, 2.4, 3, 9, [-8, 1, 3]);
      panel(s, 0.015, 1.1, 10, [-5.5, 1, 6]);
      panel(s, 0.015, 1.8, 10, [7, 1, 3]);
      panel(s, 0.02, 9, 0.9, [0, 1.2, -8]);
      panel(s, 0.02, 12, 1.2, [0, -1.6, 8]);
      panel(s, 0.75, 14, 14, [0, -8, 0]);
    }),
    brand: make(0x05071c, (s) => {
      panel(s, 6, 8, 1.6, [0, 7, 1.5], 0xe4e8ff);
      panel(s, 9, 0.9, 8, [-7, 1, 0], 0xff4e63);
      panel(s, 9, 0.9, 8, [7, 1, 0], 0x5b6cff);
      panel(s, 2, 6, 0.4, [0, 1, 8], 0xffffff);
      panel(s, 4, 6, 0.5, [0, 2.6, -8], 0x8a5cff);
    }),
  };
}

export interface RigOptions { key?: number; dome?: number; at?: [number, number, number]; size?: number; reach?: number; color?: number }

/**
 * Luz principal com área + cúpula. A cada amostra do quadro as duas mudam um pouco de lugar;
 * a média vira sombra macia e escurecimento nos cantos, como num render de estúdio.
 */
export class Rig {
  readonly key: THREE.DirectionalLight;
  readonly dome: THREE.DirectionalLight;
  readonly target = new THREE.Object3D();
  private readonly base: THREE.Vector3;
  constructor(scene: THREE.Scene, private readonly o: RigOptions = {}) {
    this.base = new THREE.Vector3(...(o.at ?? [-5, 9, 7])).normalize();
    this.key = this.light(o.key ?? 2.2, o.color ?? 0xffffff);
    this.dome = this.light(o.dome ?? 1.2, 0xffffff);
    scene.add(this.key, this.dome, this.target);
  }
  private light(power: number, color: number) {
    const l = new THREE.DirectionalLight(color, power);
    const c = this.o.reach ?? 9;
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    Object.assign(l.shadow.camera, { left: -c, right: c, top: c, bottom: -c, near: 0.1, far: c * 6 });
    l.shadow.bias = -0.0008;
    l.shadow.normalBias = c * 0.004;
    l.target = this.target;
    return l;
  }
  sample(i: number) {
    const reach = (this.o.reach ?? 9) * 3;
    const u = halton(i, 2) * 2 - 1;
    const v = halton(i, 3) * 2 - 1;
    const s = this.o.size ?? 0.16;
    this.key.position.copy(this.base).add(new THREE.Vector3(u * s, v * s, (u - v) * s * 0.5)).normalize().multiplyScalar(reach).add(this.target.position);
    const a = halton(i, 5) * Math.PI * 2;
    const y = 0.25 + 0.75 * halton(i, 7);
    const q = Math.sqrt(1 - y * y);
    this.dome.position.set(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(reach).add(this.target.position);
  }
}

/** Fundo infinito com um degradê muito leve: nem o preto nem o branco ficam chapados. */
export function backdrop(center: number, edge: number, cy = 0.55) {
  const m = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { a: { value: new THREE.Color(center) }, b: { value: new THREE.Color(edge) }, cy: { value: cy }, gain: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform vec3 a; uniform vec3 b; uniform float cy; uniform float gain; void main(){ vec2 d = (u - vec2(0.5, cy)) * vec2(0.8, 1.0); gl_FragColor = vec4(mix(a, b, smoothstep(0.0, 0.75, length(d))) * gain, 1.0); }',
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  o.frustumCulled = false;
  o.renderOrder = -1000;
  return Object.assign(o, { set: (c: THREE.ColorRepresentation, e: THREE.ColorRepresentation) => { m.uniforms.a!.value.set(c); m.uniforms.b!.value.set(e); } });
}

/** Chão que só recebe sombra. */
export function shadowFloor(y: number, opacity = 0.35, size = 80) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity }));
  o.rotation.x = -Math.PI / 2;
  o.position.y = y;
  o.receiveShadow = true;
  return o;
}
