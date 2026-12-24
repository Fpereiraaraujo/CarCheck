import * as THREE from 'three';
import { at } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { mesh } from '../components/shapes';
import { buildVehicle, FLOOR_Y, WHEEL } from '../components/VehicleModel';
import { orbit } from '../motion/camera';
import { rand, track } from '../motion/choreography';
import { ease, heavy, lerp, settle, smooth, travel } from '../motion/easing';
import { ring, spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { Type } from '../motion/typography';
import { BRAND } from '../theme/colors';
import { backdrop, Rig, shadowFloor } from '../theme/lighting';
import { flat, light } from '../theme/materials';
import type { Ctx } from './context';

const S = 1.9;

/** Cena 6: o modelo do Raio-X do app se monta, fica transparente e a câmera entra no cilindro 1. */
export function xrayReveal({ envs }: Ctx): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.brand;
  scene.environmentIntensity = 1.7;
  scene.add(backdrop(0x232a7a, 0x060822, 0.5));
  const rig = new Rig(scene, { key: 3.4, dome: 1.3, at: [2, 8, 7], reach: 7, color: 0xdfe4ff });
  const car = buildVehicle({ look: 'brand', body: '#4450b8', line: '#0a0d2a' });
  const pivot = new THREE.Group();
  pivot.scale.setScalar(S);
  car.root.position.y = -0.72;
  pivot.add(car.root);
  scene.add(pivot);
  scene.add(shadowFloor((FLOOR_Y - 0.72) * S - 0.01, 0.5));
  for (const p of car.paint) { p.transparent = true; }

  const por = new Type('POR', { cut: 'XB', size: 3, material: flat(0xffffff) });
  const dentro = new Type('DENTRO', { cut: 'CB', size: 4, material: flat(0xffffff) });
  scene.add(por, dentro);

  const c1 = car.parts.get('cyl1')!;
  const V = new THREE.Vector3();
  const halo = [0, 1].map(() => mesh(scene, new THREE.TorusGeometry(1, 0.03, 12, 90), light(BRAND.amber, 1.6), [0, 0, 0], [0, 0, 0], false));
  const amber = new THREE.Color(BRAND.amber);
  const spot = new Set<THREE.MeshStandardMaterial>();
  for (const id of ['cyl1', 'inj1']) for (const m of car.parts.get(id)!.materials) if (m.material instanceof THREE.MeshStandardMaterial) spot.add(m.material);
  const was = new Map([...spot].map((m) => [m, m.color.clone()] as const));

  const T0 = CUT.xray, tVeja = at(8, 'veja'), tPor = at(8, 'por'), tDen = at(8, 'dentro'), END = CUT.live;
  const ORDER: [string[], number, [number, number, number]][] = [
    [['wheels', 'brakes', 'suspension', 'wheelSensors'], 0, [0, -3.4, 0]],
    [['exhaustPipe', 'muffler', 'catalyst', 'fuelTank', 'fuelPump', 'fuelFilter', 'evap'], 0.08, [-5, 0, 0]],
    [['engine', 'head', 'pistons', 'rods', 'crankshaft', 'camshaft', 'valves', 'oilPan', 'cyl1', 'cyl2', 'cyl3', 'cyl4', 'inj1', 'inj2', 'inj3', 'inj4', 'exhaust', 'intake', 'throttle', 'gearbox', 'clutch'], 0.16, [0, 4.2, 0]],
  ];

  return {
    scene, rig, bloom: 0.4,
    update(t) {
      car.engine(t * 6, 0, 1);
      const early = T0 - 0.72;
      for (const p of car.parts.values()) {
        const group = ORDER.find(([ids]) => ids.includes(p.id));
        const d = group?.[1] ?? 0.24 + rand(p.id.length, 3) * 0.12;
        const from = group?.[2] ?? [4, 2, 0];
        const k = spring(t - early - d, 1.7, 0.72);
        p.group.position.set(from[0] * (1 - k), from[1] * (1 - k), from[2] * (1 - k));
        p.group.visible = k > 0.01 && p.id !== 'airbag';
      }
      // Carroceria desce por último, assenta com peso e vira vidro.
      const drop = ease(t, early + 0.32, early + 0.82, (u) => u * u);
      const bump = ring(t - early - 0.82, 2.6, 6) * 0.05;
      car.lower.position.y = (1 - drop) * 3.4 - bump;
      car.upper.position.y = (1 - drop) * 4.6 - bump;
      const clear = ease(t, tVeja + 0.12, tVeja + 0.72, smooth);
      for (const p of car.paint) { p.opacity = 1 - clear; p.depthWrite = clear < 0.4; }
      car.lower.visible = car.upper.visible = clear < 0.995;
      car.lower.castShadow = car.upper.castShadow = clear < 0.6;
      const dive = ease(t, tDen + 0.22, END - 0.1, travel);
      car.setGhost(clear * lerp(1.15, 0.35, dive));

      const yaw = track(t, [[early, 2.3], [tPor, 1.15, settle], [END, 0.95, smooth]]);
      pivot.rotation.y = 0;
      const wide = orbit([0, 0.25, 0], yaw - 0.35, lerp(0.3, 0.2, ease(t, early, tPor)), track(t, [[early, 24], [tVeja + 0.3, 32, settle], [tDen + 0.2, 30, smooth]]));
      c1.group.updateWorldMatrix(true, false);
      V.copy(c1.anchor).applyMatrix4(c1.group.matrixWorld);
      const near = orbit([V.x, V.y - 0.1, V.z], 0.95, 0.42, 5.6);

      // O texto encara a câmera, atrás do carro.
      const cy = yaw - 0.35;
      const back = 5.5;
      const place = (w: Type, y: number) => { w.position.set(-Math.sin(cy) * back, y, -Math.cos(cy) * back); w.rotation.y = cy; };
      place(por, 5.1); place(dentro, 2.0);
      const pk = spring(t - tPor + 0.1, 1.9, 0.6), dk = spring(t - tDen + 0.08, 1.7, 0.6);
      por.scale.setScalar(Math.max(0.001, (6.4 / por.width) * pk)); por.visible = pk > 0.01;
      const ds = 8.3 / dentro.width;
      dentro.scale.set(ds, Math.max(0.001, ds * 1.35 * dk), 1); dentro.visible = dk > 0.01;

      const mark = ease(t, tDen + 0.45, tDen + 0.8, smooth);
      for (const m of spot) { m.color.copy(was.get(m)!).lerp(amber, mark); m.emissive.copy(amber).multiplyScalar(mark * (1.1 + 0.4 * Math.sin(t * 8))); }
      halo.forEach((h, i) => {
        const w = (t * 1.1 + i * 0.5) % 1;
        h.visible = mark > 0.01;
        h.position.copy(V);
        h.scale.setScalar((0.25 + w * 0.75) * Math.max(0.001, mark));
        h.rotation.set(-0.42, 0.95, 0, 'YXZ');
        (h.material as THREE.MeshBasicMaterial).transparent = true; (h.material as THREE.MeshBasicMaterial).opacity = (1 - w) * mark;
      });
      const m3 = (a: [number, number, number], b: [number, number, number]) => a.map((v, i) => lerp(v, b[i]!, dive)) as [number, number, number];
      const dist = lerp(new THREE.Vector3(...wide.pos).distanceTo(new THREE.Vector3(...wide.look)), 5.6, dive);
      return { pos: m3(wide.pos, near.pos), look: m3(wide.look, near.look), lens: lerp(0.18, 0.06, dive), focus: dist, roll: track(t, [[early, -0.12], [tVeja, 0, settle], [tDen, 0], [END, 0.05, heavy]]) };
    },
  };
  void WHEEL;
}
