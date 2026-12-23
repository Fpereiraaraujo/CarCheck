import * as THREE from 'three';
import { BODIES } from '../models/xray/web/bodies';
import { buildBody } from '../models/xray/web/body';
import { buildMachine } from '../models/xray/web/machine';
import type { Part } from '../models/xray/web/kit';
import { DEFAULT_SHAPE } from '../models/xray/src/vehicle';
import { glass, graphite, light, matte, steel } from '../theme/materials';
import { BRAND } from '../theme/colors';
import { carTextures } from './paint';

const spec = BODIES.sedan;
export const WHEEL = spec.wheel;
export const FLOOR_Y = spec.wheel.y - spec.wheel.radius;

/** Os mesmos modelos do Raio-X do app, em metal e plástico neutros. */
function mono(root: THREE.Object3D) {
  const M = { steel: steel(), bright: steel({ color: 0xe2e4e8, roughness: 0.16 }), dark: graphite(), black: matte({ color: 0x1d1e21 }), pale: matte({ color: 0x8d9095, roughness: 0.5 }), glass: glass({ opacity: 0.14 }), rubber: matte({ color: 0x0c0c0d, roughness: 0.85 }) };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const a = m.material as THREE.MeshStandardMaterial;
    m.castShadow = m.receiveShadow = true;
    if (!(a instanceof THREE.MeshStandardMaterial)) { m.visible = false; m.userData.off = true; return; }
    const l = a.color.getHSL({ h: 0, s: 0, l: 0 }).l;
    if (a.transparent || a.opacity < 1) { m.material = M.glass; m.castShadow = m.receiveShadow = false; }
    else if (a.metalness >= 0.6) m.material = l > 0.8 ? M.bright : l > 0.5 ? M.steel : M.dark;
    else m.material = l < 0.12 ? M.rubber : l > 0.75 ? M.pale : M.black;
  });
}

export interface Vehicle {
  root: THREE.Group;
  lower: THREE.Mesh;
  upper: THREE.Mesh;
  parts: Map<string, Part>;
  /** Lataria translúcida do Raio-X. */
  ghost: THREE.Group;
  setGhost(k: number): void;
  /** Lataria de baixo vira acrílico transparente (0 = pintada). */
  setClear(k: number): void;
  /** Gira o motor até o ângulo `crank` e abre a vista explodida em `k`. */
  engine(crank: number, k?: number, spin?: number): void;
  only(ids: (id: string) => boolean): void;
  paint: THREE.MeshPhysicalMaterial[];
}

/** Acrílico: quase invisível de frente, escuro e brilhante nas bordas. */
const acrylicMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 } },
  vertexShader: 'varying vec3 n; varying vec3 v; varying vec3 p; void main(){ p = position; vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
  fragmentShader: `varying vec3 n; varying vec3 v; varying vec3 p; uniform float k; void main(){ if (abs(p.z) > 0.45 && (distance(p.xy, vec2(${WHEEL.front.toFixed(3)}, ${WHEEL.y})) < 0.365 || distance(p.xy, vec2(${WHEEL.rear.toFixed(3)}, ${WHEEL.y})) < 0.365)) discard; float f = 1.0 - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(mix(vec3(0.16, 0.17, 0.2), vec3(0.02), f), k * (0.07 + 0.75 * pow(f, 2.6))); }`,
});

export function buildVehicle(o: { look: 'mono' | 'brand'; body?: string; line?: string }): Vehicle {
  const body = buildBody(spec);
  const machine = buildMachine(DEFAULT_SHAPE, spec);
  if (o.look === 'mono') mono(machine.root);
  else machine.root.traverse((m) => { if ((m as THREE.Mesh).isMesh && !((m as THREE.Mesh).material as THREE.Material).transparent) m.castShadow = m.receiveShadow = true; });
  const root = new THREE.Group();
  const paint: THREE.MeshPhysicalMaterial[] = [];
  const shell = (kind: 'lower' | 'upper', geo: THREE.BufferGeometry) => {
    const m = new THREE.MeshPhysicalMaterial({ ...carTextures(kind, spec, { body: o.body ?? '#5d6066', line: o.line ?? '#101012', lamp: '#f4f6ff' }), roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    if (kind === 'lower') {
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (abs(vLp.z) > 0.45 && (distance(vLp.xy, vec2(${WHEEL.front.toFixed(3)}, ${WHEEL.y})) < 0.365 || distance(vLp.xy, vec2(${WHEEL.rear.toFixed(3)}, ${WHEEL.y})) < 0.365)) discard;`);
      };
    }
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    paint.push(m);
    root.add(mesh);
    return mesh;
  };
  const lower = shell('lower', body.lowerGeo);
  const upper = shell('upper', body.upperGeo);
  const acrylic = acrylicMaterial();
  const clear = new THREE.Mesh(body.lowerGeo, acrylic);
  clear.visible = false; clear.renderOrder = 5;
  lower.add(clear);
  const ghost = body.root;
  ghost.visible = false;
  root.add(ghost, machine.root);
  const parts = machine.parts as unknown as Map<string, Part>;
  return {
    root, lower, upper, parts, ghost, paint,
    setGhost(k) {
      ghost.visible = k > 0.003;
      for (const s of body.shells) { s.userData.a ??= s.uniforms.uAlpha!.value; s.uniforms.uAlpha!.value = (s.userData.a as number) * k; }
      for (const l of body.lines) l.material.opacity = l.opacity * k;
    },
    setClear(k) {
      const p = paint[0]!;
      clear.visible = k > 0.003;
      acrylic.uniforms.k!.value = k;
      const see = k > 0.003;
      if (p.transparent !== see) { p.transparent = see; p.needsUpdate = true; }
      p.opacity = 1 - k; p.depthWrite = k < 0.5; lower.castShadow = k < 0.6;
      p.visible = k < 0.995;
    },
    engine(crank, k = 0, spin = 0) {
      machine.update({ dt: 0, crank, turnsPerSecond: spin, heat: 0.5, charge: 1, fuel: 0.6, throttle: 0.4, misfire: [], explode: k, spotlight: null } as never);
      for (const p of parts.values()) p.group.position.copy(p.explode).multiplyScalar(k);
    },
    only(f) { for (const p of parts.values()) p.group.visible = f(p.id); },
  };
}

/** Peças do conjunto do motor (sem chassi). */
export const ENGINE = new Set(['cyl1', 'cyl2', 'cyl3', 'cyl4', 'engine', 'head', 'pistons', 'rods', 'crankshaft', 'camshaft', 'valves', 'oilPan', 'camSensor', 'crankSensor', 'knockSensor', 'coolantSensor', 'mapSensor', 'intake', 'throttle', 'inj1', 'inj2', 'inj3', 'inj4', 'exhaust', 'o2Front', 'catalyst', 'alternator', 'waterPump', 'starter', 'thermostat']);
export const SENSORS = ['camSensor', 'crankSensor', 'knockSensor', 'coolantSensor', 'mapSensor', 'o2Front'];
export const ENGINE_AT: [number, number, number] = [1.46, 0.55, 0.15];
export const heatLight = () => light(BRAND.orange, 2);
