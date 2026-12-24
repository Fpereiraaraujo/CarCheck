import * as THREE from 'three';

import type { PartId } from '../src/parts';
import type { BodySpec } from './bodies';
import { alongZ, cyl, type Kit, type V3 } from './kit';
import { C, solid } from './materials';
import { roundedBox } from './shapes';

/** Mola em espiral. */
class Coil extends THREE.Curve<THREE.Vector3> {
  constructor(
    private readonly radius: number,
    private readonly height: number,
    private readonly turns: number,
  ) {
    super();
  }

  override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const a = t * this.turns * Math.PI * 2;
    return out.set(Math.cos(a) * this.radius, t * this.height, Math.sin(a) * this.radius);
  }
}

/** Rodas, freios, sensores de roda e suspensão, nas quatro pontas do carro. */
export function buildChassis(kit: Kit, body: BodySpec) {
  const { front, rear, y, z: track, radius: r } = body.wheel;
  const wheels = kit.part('wheels');
  const brakes = kit.part('brakes');
  const sensors = kit.part('wheelSensors');
  const suspension = kit.part('suspension');

  const tyre = solid(0x2a2f63, 0.1, 0.8);
  const rim = solid(C.metal, 0.9, 0.25);
  const disc = solid(C.neutral, 0.9, 0.3);
  const caliper = solid(0xe0574f, 0.3, 0.5);
  const pad = solid(C.dark, 0.2, 0.8);
  const sensor = solid(C.fuel, 0.5, 0.35);
  const wire = solid(0x39407f, 0.2, 0.5);
  const spring = solid(C.ember, 0.6, 0.35);
  const damper = solid(C.metal, 0.85, 0.3);
  const arm = solid(C.dark, 0.7, 0.4);

  const tyreGeo = new THREE.LatheGeometry(
    [
      [r - 0.1, -0.09],
      [r - 0.03, -0.102],
      [r - 0.004, -0.08],
      [r, -0.04],
      [r, 0.04],
      [r - 0.004, 0.08],
      [r - 0.03, 0.102],
      [r - 0.1, 0.09],
    ].map(([a = 0, b = 0]) => new THREE.Vector2(a, b)),
    48,
  ).rotateX(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(r - 0.105, 0.012, 8, 40);
  const spoke = roundedBox(r - 0.12, 0.034, 0.02, 0.01).translate((r - 0.12) / 2, 0, 0);
  const coilGeo = new THREE.TubeGeometry(new Coil(0.058, 0.24, 5), 90, 0.008, 8, false);
  /** Rodas que saem para os lados quando o carro é desmontado. */
  const corners: { group: THREE.Group; side: number; push: number }[] = [];

  for (const x of [front, rear]) {
    for (const side of [1, -1]) {
      const w = new THREE.Group();
      w.position.set(x, y, side * track);
      wheels.add(w);
      corners.push({ group: w, side, push: 0.34 });
      w.add(new THREE.Mesh(tyreGeo, tyre));
      const ring = new THREE.Mesh(rimGeo, rim);
      ring.position.z = side * 0.075;
      w.add(ring);
      for (let i = 0; i < 5; i++) {
        for (const off of [-0.13, 0.13]) {
          const s = new THREE.Mesh(spoke, rim);
          s.rotation.z = (i * Math.PI * 2) / 5 + off;
          s.position.z = side * 0.07;
          w.add(s);
        }
      }

      const b = new THREE.Group();
      b.position.set(x, y, side * (track - 0.02));
      brakes.add(b);
      corners.push({ group: b, side, push: 0.12 });
      kit.put(b, alongZ(cyl(0.14, 0.02, 40)), disc);
      kit.put(b, alongZ(cyl(0.06, 0.05, 28)), disc, [0, 0, side * 0.015]);
      kit.put(b, roundedBox(0.06, 0.13, 0.062), caliper, [-0.115, 0.02, 0]);
      for (const dz of [-0.017, 0.017]) {
        kit.put(b, roundedBox(0.045, 0.1, 0.01, 0.004), pad, [-0.1, 0.02, dz]);
      }

      kit.put(sensors, cyl(0.009, 0.04, 12), sensor, [x + 0.075, y + 0.045, side * (track - 0.09)]);
      kit.put(sensors, cyl(0.004, 0.16, 8), wire, [x + 0.075, y + 0.14, side * (track - 0.09)]);

      const inner = side * (track - 0.17);
      const strut = new THREE.Group();
      strut.position.set(x - 0.01, y + 0.1, inner);
      strut.rotation.x = -side * 0.12;
      suspension.add(strut);
      kit.put(strut, cyl(0.027, 0.24, 20), damper, [0, 0.08, 0]);
      kit.put(strut, cyl(0.012, 0.28, 14), damper, [0, 0.29, 0]);
      kit.put(strut, coilGeo, spring, [0, 0.17, 0]);
      kit.put(strut, cyl(0.07, 0.012, 28), arm, [0, 0.165, 0]);
      kit.put(strut, cyl(0.066, 0.02, 28), arm, [0, 0.42, 0]);
      const lower = kit.put(suspension, roundedBox(0.07, 0.022, 0.36, 0.01), arm, [
        x,
        y - 0.075,
        side * (track - 0.24),
      ]);
      lower.rotation.x = side * 0.06;
    }
  }

  const anchors: Partial<Record<PartId, V3>> = {
    wheels: [front, y, track + 0.06],
    brakes: [front - 0.1, y + 0.03, track - 0.03],
    wheelSensors: [front + 0.075, y + 0.06, track - 0.09],
    suspension: [front, y + 0.36, track - 0.2],
  };
  let out = 0;
  return {
    anchors,
    /** `spread` é a abertura do desenho desmontado (0 a 1). */
    update(spread: number) {
      if (spread === out) return;
      out = spread;
      for (const { group, side, push } of corners) {
        const base = group.parent?.userData.part === 'brakes' ? track - 0.02 : track;
        group.position.z = side * (base + push * spread);
      }
    },
  };
}
