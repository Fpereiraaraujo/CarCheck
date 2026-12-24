import * as THREE from 'three';
import { mesh, slab } from '../components/shapes';
import { labelGeometry, type Cut } from '../motion/typography';
import { Rig, type RigOptions } from '../theme/lighting';
import { flat, graphite, light, matte, steel } from '../theme/materials';
import type { Ctx } from '../scenes/context';

/** Paleta do app: 65% marinho, índigo e violeta; 20% coral e laranja; 15% branco e metal. */
export const U = { navy: 0x0b1029, indigo: 0x25215e, violet: 0x6954f5, coral: 0xff526b, orange: 0xff8959, ice: 0xf2f4ff, amber: 0xffb52e, mist: 0x9aa1da } as const;

/** Fundo com profundidade: degradê índigo para marinho e duas manchas de luz grandes que podem andar. */
export function fundo() {
  const u = {
    a: { value: new THREE.Color(0x2b2a7c) }, b: { value: new THREE.Color(0x090d24) },
    v: { value: new THREE.Vector4(0.12, 0.72, 0.5, 0.5) }, c: { value: new THREE.Vector4(0.95, 0.3, 0.45, 0.2) },
    violet: { value: new THREE.Color(0x4a35d8) }, coral: { value: new THREE.Color(0xff526b) },
  };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `varying vec2 q; uniform vec3 a, b, violet, coral; uniform vec4 v, c;
      float blob(vec4 k){ vec2 d = (q - k.xy) * vec2(0.5625, 1.0); return exp(-dot(d, d) / (k.z * k.z * 0.22)) * k.w; }
      void main(){ vec2 d = (q - vec2(0.5, 0.55)) * vec2(0.7, 1.0); vec3 x = mix(a, b, smoothstep(0.0, 0.62, length(d))); gl_FragColor = vec4(x + violet * blob(v) * 0.55 + coral * blob(c) * 0.5, 1.0); }`,
  }));
  o.frustumCulled = false; o.renderOrder = -1000;
  return Object.assign(o, {
    violet: (x: number, y: number, k = 0.5) => u.v.value.set(x, y, 0.5, k),
    coral: (x: number, y: number, k = 0.2) => u.c.value.set(x, y, 0.45, k),
  });
}

/** Estúdio padrão da campanha: fundo, luz principal fria e dois recortes, violeta e coral. */
export function studio({ envs }: Ctx, o: { env?: number; rig?: RigOptions; rim?: number } = {}) {
  const scene = new THREE.Scene();
  scene.environment = envs.brand;
  scene.environmentIntensity = o.env ?? 1.4;
  const back = fundo();
  scene.add(back);
  const rig = new Rig(scene, { key: 2.6, dome: 0.9, at: [-3, 8, 8], reach: 9, color: 0xe6e9ff, ...o.rig });
  const violet = new THREE.PointLight(U.violet, o.rim ?? 260, 60, 1.3);
  const coral = new THREE.PointLight(U.coral, (o.rim ?? 260) * 0.65, 60, 1.3);
  violet.position.set(-9, 4, -5); coral.position.set(9, 2.5, -4);
  scene.add(violet, coral);
  return { scene, back, rig, violet, coral };
}

/** Plataforma circular. `y` é o topo; o reflexo do carro fica por conta de `mirrored`. */
export function platform(scene: THREE.Object3D, y: number, r = 5.1) {
  const g = new THREE.Group();
  g.position.y = y;
  const top = new THREE.MeshPhysicalMaterial({ color: 0x0d1130, metalness: 0.4, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, transparent: true, opacity: 0.8 });
  mesh(g, new THREE.CylinderGeometry(r, r, 0.04, 160), top, [0, -0.02, 0]).castShadow = false;
  // Pedestal alto: esconde o que passa por baixo do tampo e some no escuro.
  const wall = new THREE.ShaderMaterial({
    uniforms: { a: { value: new THREE.Color(0x343a94) }, b: { value: new THREE.Color(0x0a0e27) }, v: { value: new THREE.Color(U.violet) }, c: { value: new THREE.Color(U.coral) } },
    vertexShader: 'varying float y; varying vec3 n; void main(){ y = uv.y; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float y; varying vec3 n; uniform vec3 a, b, v, c; void main(){ float d = 1.0 - y; float k = exp(-d * 7.0); float e = pow(1.0 - abs(n.z), 2.0); vec3 x = mix(b, a * (0.35 + 0.35 * n.z), k); x += (n.x < 0.0 ? v * 0.55 : c * 0.4) * e * exp(-d * 5.0); x += a * 0.5 * (smoothstep(0.035, 0.03, d) - smoothstep(0.03, 0.02, d)); gl_FragColor = vec4(x, 1.0); }',
  });
  const well = mesh(g, new THREE.CylinderGeometry(r, r, 9, 160, 1, true), wall, [0, -4.52, 0], [0, 0, 0], false);
  const ring = mesh(g, new THREE.TorusGeometry(r * 1.004, 0.022, 10, 200), light(U.violet, 1.5), [0, -0.07, 0], [Math.PI / 2, 0, 0], false);
  const marks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.006, 0.2), flat(0x6f76bd), 72);
  const o = new THREE.Object3D();
  for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; o.position.set(Math.sin(a) * r * 0.93, 0.004, Math.cos(a) * r * 0.93); o.rotation.set(0, a, 0); o.scale.set(1, 1, i % 6 ? 0.55 : 1.5); o.updateMatrix(); marks.setMatrixAt(i, o.matrix); }
  g.add(marks);
  scene.add(g);
  return { g, ring, well, marks, top };
}

/** Reflexo: cópia espelhada que segue o original peça por peça. */
export function mirrored(src: THREE.Object3D, y: number) {
  const holder = new THREE.Group();
  const copy = src.clone(true);
  holder.add(copy);
  holder.scale.y = -1;
  holder.position.y = 2 * y;
  const from: THREE.Object3D[] = [], to: THREE.Object3D[] = [];
  src.traverse((o) => from.push(o)); copy.traverse((o) => { to.push(o); o.castShadow = false; });
  return { holder, sync() { from.forEach((a, i) => { const b = to[i]!; b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); b.visible = a.visible; }); } };
}

/** Lente de inspeção: aro de metal, borda violeta e um reflexo no vidro. O miolo mostra a outra cena. */
export function lens(portal: THREE.Material) {
  const g = new THREE.Group();
  const glass = mesh(g, new THREE.CircleGeometry(1, 128), portal, [0, 0, 0], [0, 0, 0], false);
  mesh(g, new THREE.TorusGeometry(1.035, 0.05, 24, 160), steel({ color: 0xdfe3ff, roughness: 0.14 }));
  mesh(g, new THREE.TorusGeometry(1.1, 0.03, 16, 160), graphite({ color: 0x23265c }), [0, 0, -0.03]);
  mesh(g, new THREE.TorusGeometry(0.985, 0.009, 8, 160), light(U.violet, 1.8), [0, 0, 0.02], [0, 0, 0], false);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
  mesh(g, new THREE.RingGeometry(0.84, 0.9, 80, 1, 1.9, 0.95), shine, [0, 0, 0.03], [0, 0, 0], false);
  mesh(g, new THREE.RingGeometry(0.84, 0.9, 80, 1, 1.72, 0.1), shine, [0, 0, 0.03], [0, 0, 0], false);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; mesh(g, new THREE.BoxGeometry(0.012, i % 5 ? 0.03 : 0.06, 0.02), flat(0xaab0e8), [Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0.02], [0, 0, a - Math.PI / 2], false); }
  return { g, glass };
}

/** Texto curto de uma malha só, altura das maiúsculas `h`. */
export function word(parent: THREE.Object3D, text: string, cut: Cut, h: number, mat: THREE.Material, at: [number, number, number] = [0, 0, 0], align: -1 | 0 | 1 = 0) {
  const geo = labelGeometry(text, cut);
  const w = (geo.userData.width as number) * h;
  const m = mesh(parent, geo, mat, [at[0] - (align * w) / 2, at[1], at[2]], [0, 0, 0], false);
  m.scale.setScalar(h);
  return Object.assign(m, { w });
}

/** Etiqueta técnica: placa translúcida, título, valor e o fio que a liga à peça. */
export function tag(scene: THREE.Object3D, title: string, value: string, color: number) {
  const g = new THREE.Group();
  const v = labelGeometry(value, 'XB').userData.width as number, k = labelGeometry(title, 'NM').userData.width as number;
  const w = Math.max(v * 0.34, k * 0.17) + 0.62;
  mesh(g, slab(w, 1.02, 0.07, 0.2, 0.02), matte({ color: 0x1b2058, roughness: 0.35, clearcoat: 0.6 }));
  mesh(g, slab(0.07, 0.62, 0.05, 0.03, 0.01), light(color, 1.1), [-w / 2 + 0.17, 0, 0.04], [0, 0, 0], false);
  word(g, title, 'NM', 0.17, flat(U.mist), [-w / 2 + 0.36, 0.26, 0.05], -1);
  word(g, value, 'XB', 0.34, flat(color === U.amber ? U.amber : 0xffffff), [-w / 2 + 0.36, -0.14, 0.05], -1);
  const wire = mesh(scene, new THREE.CylinderGeometry(0.014, 0.014, 1, 8), light(color, 0.9), [0, 0, 0], [0, 0, 0], false);
  const dot = mesh(scene, new THREE.SphereGeometry(0.07, 20, 14), light(color, 1.4), [0, 0, 0], [0, 0, 0], false);
  scene.add(g);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  return {
    g, w,
    /** Fio da peça `from` até a etiqueta, crescendo de 0 a 1. */
    link(from: THREE.Vector3, side: number, k: number, show: boolean) {
      wire.visible = dot.visible = show && k > 0.01;
      dot.position.copy(from);
      A.set((-side * w) / 2 * g.scale.x, 0, 0).applyQuaternion(g.quaternion).add(g.position).sub(from).multiplyScalar(Math.max(0.001, k));
      wire.position.copy(from).addScaledVector(A, 0.5);
      wire.scale.y = A.length();
      wire.quaternion.setFromUnitVectors(UP, B.copy(A).normalize());
    },
  };
}
