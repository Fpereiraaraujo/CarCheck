import * as THREE from 'three';
import { mesh } from '../../components/shapes';
import { buildVehicle, ENGINE } from '../../components/VehicleModel';
import { rand, stagger } from '../../motion/choreography';
import { ease, leave, lerp, settle, smooth, travel } from '../../motion/easing';
import { spring } from '../../motion/springs';
import type { FilmScene } from '../../motion/stage';
import { Type } from '../../motion/typography';
import type { Ctx } from '../../scenes/context';
import { brandFill, flat, light } from '../../theme/materials';
import { platform, studio, tag, U } from '../palco';
import { CUT } from '../tempo';
import { shotAt, yawAt } from './inspect';
import { FLOOR, S } from './UsedCarHook';

/** Para onde cada grupo vai na desmontagem, em unidades do modelo, e quando sai (segundos depois do corte). */
const MOVES: [string[], [number, number, number], number][] = [
  [['wheels', 'brakes', 'wheelSensors', 'suspension', 'halfShafts'], [0, -0.42, 0], 0.18],
  [['radiator', 'fan', 'reservoir'], [0.45, 0.1, 0], 0.42],
  [['gearbox', 'clutch', 'starter', 'differential'], [-0.75, 0.1, 0.35], 0.62],
  [['exhaustPipe', 'muffler', 'catalyst', 'o2Rear', 'fuelTank', 'fuelPump', 'fuelFilter', 'evap'], [-0.1, -0.3, 0.1], 0.8],
  [['battery', 'ecu', 'airFilter', 'abs', 'obdPort', 'pedal'], [-0.1, 0.75, -0.3], 0.95],
];

/** Cena 3, por dentro: o modelo do Raio-X do app se desmonta. Também é o que se vê dentro da lente na cena 2. */
export function vehicleInspection(ctx: Ctx): FilmScene {
  const { scene, back, rig } = studio(ctx, { env: 1.75, rig: { key: 3.2, dome: 1.2 }, rim: 200 });
  const car = buildVehicle({ look: 'brand' });
  car.lower.visible = car.upper.visible = false;
  const pivot = new THREE.Group();
  pivot.scale.setScalar(S);
  car.root.position.y = -0.72;
  pivot.add(car.root);
  scene.add(pivot);
  const disc = platform(scene, FLOOR);
  disc.top.opacity = 0.55;

  const e = new Type('E POR', { cut: 'XB', size: 1.5, material: flat(0xf2f4ff) });
  const dentro = new Type('DENTRO?', { cut: 'CB', size: 2.2, material: brandFill(U.coral, U.orange, -4, 4) });
  e.fit(8.1);
  scene.add(e, dentro);

  // Posição de cada etiqueta no quadro, em volta do motor (direita, altura, na frente).
  const TAGS = [
    { part: 'cyl1', a: 'IGNIÇÃO', b: 'P0301', c: U.amber, at: [0.98, 1.72, 1.1], side: 1, d: 1.45 },
    { part: 'coolantSensor', a: 'TEMPERATURA', b: '92 °C', c: U.violet, at: [-1.0, 1.98, 0.8], side: -1, d: 1.58 },
    { part: 'crankSensor', a: 'ROTAÇÃO', b: '850 RPM', c: U.violet, at: [-0.92, -1.05, 1.1], side: -1, d: 1.72 },
    { part: 'catalyst', a: 'EMISSÕES', b: 'P0420', c: U.amber, at: [0.72, -1.32, 2.0], side: 1, d: 1.86 },
    { part: 'battery', a: 'BATERIA', b: '14,1 V', c: U.violet, at: [1.05, 0.55, 0.9], side: 1, d: 2.0 },
  ] as const;
  const tags = TAGS.map((d) => ({ d, k: tag(scene, d.a, d.b, d.c) }));

  const amber = new THREE.Color(U.amber);
  const spot = new Set<THREE.MeshStandardMaterial>();
  for (const id of ['cyl1', 'inj1']) for (const m of car.parts.get(id)!.materials) if (m.material instanceof THREE.MeshStandardMaterial) spot.add(m.material);
  const was = new Map([...spot].map((m) => [m, m.color.clone()] as const));
  const scan = mesh(scene, new THREE.TorusGeometry(5.0, 0.02, 8, 160), light(U.coral, 1.6), [0, 0, 0], [Math.PI / 2, 0, 0], false);

  const V = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), R = new THREE.Quaternion();
  const B = CUT.inside, C = CUT.scanner;
  return {
    scene, rig, bloom: 0.38,
    update(t) {
      const shot = shotAt(t);
      pivot.rotation.y = yawAt(t);
      disc.marks.rotation.y = yawAt(t);
      const q = t - B;
      const back0 = ease(t, C - 0.42, C, travel); // no fim tudo é puxado para o centro
      const engineUp = spring(q - 0.28, 1.25, 0.72);
      const burst = ease(q, 1.05, 2.2, settle);
      car.engine(t * 6, 0.55 * burst * (1 - back0), 1);
      for (const p of car.parts.values()) {
        const mv = MOVES.find(([ids]) => ids.includes(p.id));
        const k = mv ? spring(q - mv[2], 1.35, 0.7) * (1 - back0) : 0;
        if (mv) p.group.position.set(mv[1][0] * k, mv[1][1] * k, mv[1][2] * k).addScaledVector(p.explode, 0.25 * k);
        else if (ENGINE.has(p.id)) { p.group.position.y += 0.62 * engineUp * (1 - back0); p.group.position.x += 0.12 * engineUp; }
        p.group.visible = p.id !== 'airbag';
      }
      // A carroceria sobe inteira e fica pairando como desenho.
      const lift = spring(q - 0.02, 1.1, 0.75) * (1 - back0);
      car.ghost.position.y = lift * 1.5;
      car.setGhost(lerp(1.15, 0.42, Math.min(1, Math.max(0, lift))) * (1 - back0));
      back.violet(0.5, 0.55, 0.55 + 0.25 * ease(q, 0, 0.5)); back.coral(0.9, 0.2, 0.2);

      // Palavras no lugar exato de BONITO POR FORA: só a lente mostra.
      const out = ease(t, B + 0.32, B + 0.75, leave);
      e.position.set(0, 5.95, -3); dentro.position.set(0, 3.85, -3);
      const s = 8.6 / dentro.width;
      dentro.scale.set(s, s * 1.12, s);
      e.visible = dentro.visible = t > CUT.reveal + 1;
      for (const w of [e, dentro]) w.each((c, n) => { c.o.position.y = out * (4 + rand(c.i, 2) * 5); c.o.position.x = c.x * (1 + out * 1.2); c.o.rotation.set(out * (rand(c.i, 3) - 0.5) * 5, out * 3 * (rand(c.i, 4) - 0.5), 0); c.o.position.z = out * 14 * rand(c.i, 5); c.o.scale.setScalar(out < 0.98 ? 1 : 0.001); void n; });

      const mark = ease(q, 1.25, 1.6, smooth);
      for (const m of spot) { m.color.copy(was.get(m)!).lerp(amber, mark); m.emissive.copy(amber).multiplyScalar(mark * (0.9 + 0.35 * Math.sin(t * 9))); }
      // Varredura coral que passa uma vez, na hora em que a carroceria solta.
      const sw = ease(q, 0.05, 0.95, travel);
      scan.visible = q > 0.02 && q < 0.95;
      scan.position.y = lerp(FLOOR + 0.1, 5.2, sw);

      // Etiquetas presas ao quadro da câmera, fios presos às peças.
      Z.set(shot.pos[0] - shot.look[0], shot.pos[1] - shot.look[1], shot.pos[2] - shot.look[2]).normalize();
      X.set(0, 1, 0).cross(Z).normalize(); Y.copy(Z).cross(X);
      const basis = new THREE.Matrix4().makeBasis(X, Y, Z);
      tags.forEach(({ d, k }, i) => {
        const p = car.parts.get(d.part)!;
        p.group.updateWorldMatrix(true, false);
        V.copy(p.anchor).applyMatrix4(p.group.matrixWorld);
        const on = spring(q - d.d, 2.1, 0.62);
        // Saída: as leituras voam para a câmera e viram o scanner da cena seguinte.
        const go = ease(t, C - 0.5 + stagger(i, tags.length, 0.04), C + 0.04, leave);
        k.g.position.set(shot.look[0], shot.look[1], shot.look[2]).addScaledVector(X, d.at[0] * (1 - go * 0.8) + (1 - on) * d.side * 1.2).addScaledVector(Y, d.at[1] * (1 - go * 0.8) + Math.sin(t * 1.6 + i) * 0.02).addScaledVector(Z, d.at[2] + go * 2.2);
        k.g.quaternion.setFromRotationMatrix(basis).multiply(R.setFromEuler(new THREE.Euler(0, (1 - on) * d.side * 1.6 - d.side * 0.12, go * d.side)));
        k.g.scale.setScalar(Math.max(0.001, on * 0.46));
        k.g.visible = on > 0.01;
        k.link(V, d.side, ease(q, d.d - 0.05, d.d + 0.3, settle), go < 0.05 && on > 0.01);
      });
      return shot;
    },
  };
}
