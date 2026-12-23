import * as THREE from 'three';
import { start } from '../audio/markers';
import { CUT } from '../audio/timeline';
import { buildVehicle, ENGINE, ENGINE_AT, SENSORS } from '../components/VehicleModel';
import { mesh } from '../components/shapes';
import { GRID, orbit } from '../motion/camera';
import { stagger, track } from '../motion/choreography';
import { ease, heavy, leave, lerp, settle, smooth, span, travel } from '../motion/easing';
import { ring, spring } from '../motion/springs';
import type { FilmScene } from '../motion/stage';
import { labelGeometry, Type } from '../motion/typography';
import { BRAND } from '../theme/colors';
import { backdrop, Rig } from '../theme/lighting';
import { brandFill, flat, light, porcelain, steel } from '../theme/materials';
import type { Ctx } from './context';

const S = 9.5;
const HALF = Math.PI / 2;

/** Cena 3: quatro microcomposições no mesmo motor, uma para cada palavra. */
export function engineExplosion({ envs, portal }: Ctx, next: () => FilmScene): FilmScene {
  const scene = new THREE.Scene();
  scene.environment = envs.dark;
  scene.environmentIntensity = 1.7;
  scene.add(backdrop(0x101114, 0x020203, 0.5));
  const rig = new Rig(scene, { key: 4.2, dome: 1.4, at: [-3, 6, 8], reach: 7 });

  const car = buildVehicle({ look: 'mono' });
  car.upper.visible = car.lower.visible = false;
  const motor = new THREE.Group();
  motor.scale.setScalar(S);
  car.root.position.set(-ENGINE_AT[0], -ENGINE_AT[1], -ENGINE_AT[2]);
  motor.add(car.root);
  scene.add(motor);

  // Só os pistões e as camisas esquentam.
  const hot = steel({ color: 0xd9dbdf, roughness: 0.25 });
  for (const id of ['pistons']) car.parts.get(id)!.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = hot; });
  const warm = new THREE.PointLight(BRAND.orange, 0, 14, 1.6);
  scene.add(warm);

  const [T1, T2, T3, T4] = [start(2), start(3), start(4), start(5)];
  const END = CUT.hidden;

  const temp = new Type('TEMPERATURA', { cut: 'CB', size: 3.1, material: flat(0x2b2c31) });
  const tempHot = new Type('TEMPERATURA', { cut: 'CB', size: 3.1, material: brandFill(BRAND.coral, BRAND.orange, -4.4, -1.6) });
  const rot = new Type('ROTAÇÃO', { cut: 'XB', size: 1.3, depth: 0.4, bevel: 0.04, material: porcelain() });
  const sen = new Type('SENSORES', { cut: 'XB', size: 1.3, depth: 0.25, bevel: 0.03, material: porcelain() });
  sen.fit(7.9);
  const fal = new Type('FALHAS', { cut: 'XT', to: 'XB', size: 1.5, material: flat(0xf4f4f2) });
  scene.add(temp, tempHot, rot, sen, fal);

  // Conta-giros: marcas em volta da polia.
  const dial = new THREE.Group();
  const tick = flat(0xd9dade);
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; mesh(dial, new THREE.PlaneGeometry(i % 5 ? 0.02 : 0.05, i % 5 ? 0.22 : 0.42), tick, [Math.cos(a) * 1.86, Math.sin(a) * 1.86, 0], [0, 0, a - HALF], false); }
  scene.add(dial);

  const dots = SENSORS.map((id) => {
    const p = car.parts.get(id)!;
    const dot = mesh(scene, new THREE.SphereGeometry(0.11, 24, 16), light(BRAND.indigo, 3.2), [0, 0, 0], [0, 0, 0], false);
    const halo = mesh(scene, new THREE.TorusGeometry(0.34, 0.018, 12, 60), light(0xffffff, 1.1), [0, 0, 0], [0, 0, 0], false);
    return { p, dot, halo };
  });

  // P0301 em blocos; a janela para a próxima cena fica no miolo do primeiro zero.
  const code = new THREE.Group();
  const amber = porcelain({ color: 0xffb040, emissive: new THREE.Color(BRAND.amber), emissiveIntensity: 0.35 });
  const digits = [...'P0301'].map((c, i) => {
    const g = new THREE.Group();
    const geo = labelGeometry(c, 'CB', 0.34);
    mesh(g, geo, i === 4 ? amber : steel({ color: 0xe6e8ec, roughness: 0.3 }));
    code.add(g);
    return { g, w: geo.userData.width as number };
  });
  const total = digits.reduce((a, d) => a + d.w, 0);
  let x = -total / 2;
  const xs = digits.map((d) => { const c = x + d.w / 2; x += d.w; return c; });
  const hole = mesh(code, new THREE.PlaneGeometry(0.46, 1.1), portal(), [xs[1]!, 0, -0.1], [0, 0, 0], false);
  code.scale.set(7.5 / total, (7.5 / total) * 1.5, 7.5 / total);
  scene.add(code);
  const V = new THREE.Vector3();

  return {
    scene, rig, bloom: 0.35,
    portal: (t) => (t > END - 0.62 ? next() : null),
    update(t) {
      const yaw = track(t, [[CUT.engine - 0.4, -HALF - 0.75], [T1 + 0.5, -HALF + 0.06, settle], [T2 - 0.34, -HALF + 0.16, smooth], [T2 + 0.16, 0.0, heavy], [T3 - 0.36, 0.06], [T3 + 0.25, 0.7, heavy], [T4 - 0.3, 0.5, smooth], [T4 + 0.15, 0, heavy]]);
      const inA = ease(t, CUT.engine - 0.5, CUT.engine + 0.5, settle);
      const b = ease(t, T2 - 0.34, T2 + 0.16, heavy);
      const c = ease(t, T3 - 0.36, T3 + 0.22, heavy);
      const d = ease(t, T4 - 0.3, T4 + 0.15, heavy);

      // Rotação do virabrequim com variação de velocidade: acelera na palavra "rotação".
      const turn = (u: number) => u * 5 + 13 * smooth(span(u, T2 - 0.3, T2 + 0.8)) + 3 * smooth(span(u, T3, T4));
      const open = track(t, [[CUT.engine - 0.5, 0.9], [T1 + 0.45, 0.32, settle], [T2 - 0.3, 0.38], [T2 + 0.2, 0.12, travel], [T3 - 0.3, 0.12], [T3 + 0.35, 0.85, settle], [T4 - 0.2, 0.95], [T4 + 0.3, 0.9]]);
      car.engine(turn(t), open, 2);
      const core = new Set(['pistons', 'rods', 'crankshaft', 'valves', 'camshaft', 'engine', 'head', 'cyl1', 'cyl2', 'cyl3', 'cyl4']);
      car.only((id) => (c > 0.35 ? ENGINE.has(id) : core.has(id)));
      motor.position.set(0, lerp(0, 1.2, d) + track(t, [[T1 - 0.3, 0.3], [T2, 0.2]]) * (1 - b), lerp(0, -9, d));
      motor.position.z -= 0.95 * (1 - b);

      const heat = ease(t, T1 + 0.02, T1 + 0.65, smooth) * (1 - ease(t, T2 - 0.1, T2 + 0.4, smooth));
      hot.color.setHex(0xd9dbdf).lerp(new THREE.Color(BRAND.coral), heat);
      hot.emissive.set(BRAND.orange).lerp(new THREE.Color(BRAND.coral), 0.45).multiplyScalar(heat * 1.05);
      warm.position.set(-1.5, 1.4, 0); warm.intensity = heat * 26;

      // TEMPERATURA: de pé, enche como um termômetro.
      const tk = 9.6 / temp.width;
      const tOut = ease(t, T2 - 0.36, T2 - 0.02, leave);
      for (const w of [temp, tempHot]) {
        w.rotation.set(0, -HALF, HALF, 'YXZ');
        w.position.set(-2.4, lerp(-3, 0, inA) + tOut * 17, 2.0);
        w.scale.set(tk, tk * 1.6, 1);
        w.visible = b < 0.98;
      }
      const L = temp.width / 2;
      tempHot.updateWorldMatrix(true, false);
      const lvl = lerp(-L, L, ease(t, T1 + 0.02, T1 + 0.72, travel)) * tk + tempHot.position.y;
      tempHot.o.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), lvl)];
      temp.o.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -lvl)];

      // ROTAÇÃO: letras em órbita da polia.
      const rk = spring(t - T2 + 0.12, 1.6, 0.6);
      const rOut = ease(t, T3 - 0.36, T3 - 0.05, leave);
      rot.visible = dial.visible = rk > 0.01 && rOut < 0.99;
      const swirl = -5.4 * (1 - settle(span(t, T2 - 0.15, T2 + 0.85))) - (t - T2) * 0.25;
      const rad = 2.62 + (1 - rk) * 5 + rOut * 9;
      rot.each((ch, n) => {
        const a = HALF - (ch.i - (n - 1) / 2) * 0.47 + swirl;
        ch.o.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 3.2);
        ch.o.rotation.z = a - HALF;
      });
      const hub: [number, number] = [0, (0.4 - ENGINE_AT[1]) * S];
      rot.position.set(hub[0], hub[1], 0);
      dial.position.set(hub[0], hub[1], 3.1); dial.rotation.z = -swirl * 0.6; dial.scale.setScalar(Math.max(0.001, rk * (1 + rOut * 2)));

      // SENSORES: pontos acendem em profundidade.
      const sOut = ease(t, T4 - 0.3, T4 + 0.02, leave);
      sen.rotation.y = yaw; sen.position.set(0, 5.6, 0);
      sen.visible = t > T3 - 0.25 && sOut < 0.99;
      sen.each((ch, n) => {
        const k = spring(t - T3 + 0.12 - stagger(ch.i, n, 0.05, 'center'), 1.8, 0.62);
        ch.o.position.z = (1 - k) * (ch.i % 2 ? 22 : -34) + (ch.i % 2 ? 0.3 : -0.3) * Math.sin((t - T3) * 2.4);
        ch.o.position.y = sOut * 6;
        ch.o.scale.setScalar(k > 0.01 ? 1 : 0.001);
      });
      dots.forEach(({ p, dot, halo }, i) => {
        const k = spring(t - T3 - 0.02 - i * 0.085, 2.6, 0.5) * (1 - ease(t, T4 - 0.25, T4 + 0.05));
        p.group.updateWorldMatrix(true, false);
        V.copy(p.anchor).applyMatrix4(p.group.matrixWorld);
        dot.position.copy(V); halo.position.copy(V);
        dot.visible = halo.visible = k > 0.01;
        dot.scale.setScalar(Math.max(0.001, k * 1.25)); halo.scale.setScalar(Math.max(0.001, k * (1 + 0.25 * Math.sin(t * 9 + i))));
        halo.rotation.set(0, lerp(0.62, 0.3, d), 0);
      });

      // FALHAS: o código cai em blocos pesados.
      code.position.set(0, -0.9, 2.5);
      code.visible = t > T4 - 0.3;
      digits.forEach(({ g }, i) => {
        const at = T4 - 0.16 + i * 0.085;
        const k = ease(t, at, at + 0.2, (u) => u * u);
        const hit = t - at - 0.2;
        g.position.set(xs[i]!, (1 - k) * 8.5 + Math.max(0, ring(hit, 3.4, 9)) * 0.22, ring(hit, 5, 9) * 0.12);
        g.scale.set(1 + ring(hit + 0.02, 5, 10) * 0.07, 1 - ring(hit + 0.02, 5, 10) * 0.12, 1);
        g.rotation.z = (1 - k) * (i % 2 ? 0.3 : -0.3);
      });
      amber.emissiveIntensity = 0.35 + 0.9 * spring(t - T4 - 0.42, 2, 0.5);
      fal.position.set(0, 3.55, 2.5);
      fal.visible = t > T4 - 0.06;
      fal.setWeight(ease(t, T4 - 0.05, T4 + 0.42, travel)); fal.scale.setScalar(7.5 / fal.width);
      const shake = [0, 1, 2, 3, 4].reduce((a, i) => a + ring(t - (T4 + 0.04 + i * 0.085), 9, 12), 0);

      const dive = ease(t, END - 0.58, END + 0.02, heavy);
      hole.visible = t > END - 0.62;
      const zx = xs[1]! * code.scale.x;

      const pitch = track(t, [[CUT.engine - 0.4, 0.5], [T1 + 0.5, 0.08, settle], [T2, 0.02], [T3 + 0.2, 0.2, heavy], [T4 + 0.15, 0, heavy]]);
      const dist = track(t, [[CUT.engine - 0.45, 12], [T1 + 0.4, 25, settle], [T2 - 0.3, 23.5], [T2 + 0.16, 27.5, heavy], [T3 - 0.3, 25.5], [T3 + 0.25, GRID + 3, heavy], [T4 - 0.3, GRID], [T4 + 0.15, GRID, heavy]]);
      const s = orbit([0, lerp(0, hub[1] * 0.55, b * (1 - c)), 0], yaw, pitch, dist);
      return {
        pos: [lerp(s.pos[0], zx, dive) + shake * 0.05, lerp(s.pos[1], -0.9, dive) + shake * 0.12, lerp(s.pos[2], 3.2, dive)],
        look: [lerp(s.look[0], zx, dive), lerp(s.look[1], -0.9, dive), 0],
        roll: track(t, [[CUT.engine - 0.4, 0.5], [T1 + 0.4, 0, settle], [T2 - 0.3, 0], [T2 - 0.05, -0.22, travel], [T2 + 0.25, 0, settle], [T3 - 0.1, 0.12, travel], [T3 + 0.3, 0, settle]]),
        lens: lerp(track(t, [[T1, 0.36], [T2, 0.3], [T3, 0.42], [T4 + 0.1, 0.1]]), 0, dive),
        focus: t < T2 - 0.1 ? dist - 1 : t < T3 - 0.1 ? dist - 3 : undefined,
      };
    },
  };
}
