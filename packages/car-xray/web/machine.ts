import * as THREE from 'three';

import {
  CRANK_RADIUS,
  cylinderAngle,
  FIRING_ORDER,
  pistonHeight,
  ROD_LENGTH,
  strokeOf,
  valveLift,
} from '../src/cycle';
import type { PartId } from '../src/parts';
import { C, flowMaterial, glass, solid } from './materials';
import { roundedBox, tube } from './shapes';

type V3 = readonly [number, number, number];

/** Eixo do virabrequim e posição dos cilindros (motor transversal, cilindro 1 à direita). */
const EX = 1.46;
const CRANK_Y = 0.4;
const DECK_Y = 0.625;
const cylZ = (n: number) => 0.4 - n * 0.1;
const BORE = 0.0385;

export interface Part {
  id: PartId;
  group: THREE.Group;
  anchor: THREE.Vector3;
  explode: THREE.Vector3;
  materials: { material: THREE.Material; opacity: number; transparent: boolean }[];
  /** 1 = normal, 0 = quase invisível (outra peça está em destaque). */
  shown: number;
}

export interface MachineInput {
  dt: number;
  crank: number;
  turnsPerSecond: number;
  heat: number | null;
  charge: number | null;
  fuel: number | null;
  misfire: readonly number[];
  explode: number;
  /** Cilindro em destaque: a câmara dele continua acesa com o resto apagado. */
  spotlight: number | null;
}

export interface Machine {
  root: THREE.Group;
  parts: Map<PartId, Part>;
  /** Mangueiras e tubos que ligam as peças; somem quando o motor é desmontado. */
  links: THREE.ShaderMaterial[];
  update(input: MachineInput): void;
}

const cyl = (r: number, h: number, seg = 28, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
const alongZ = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
const alongX = (g: THREE.BufferGeometry) => g.rotateZ(Math.PI / 2);

export function buildMachine(): Machine {
  const root = new THREE.Group();
  const parts = new Map<PartId, Part>();
  const links: THREE.ShaderMaterial[] = [];

  const part = (id: PartId, explode: V3 = [0, 0, 0]): THREE.Group => {
    const group = new THREE.Group();
    group.userData.part = id;
    root.add(group);
    parts.set(id, {
      id,
      group,
      anchor: new THREE.Vector3(),
      explode: new THREE.Vector3(...explode),
      materials: [],
      shown: 1,
    });
    return group;
  };
  const put = (
    g: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    at: V3 = [0, 0, 0],
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...at);
    g.add(m);
    return m;
  };
  const link = (points: V3[], radius: number, color: number, repeat = 6) => {
    const m = flowMaterial(color, repeat);
    links.push(m);
    root.add(new THREE.Mesh(tube(points, radius, 64), m));
    return m;
  };

  // ---- Bloco, virabrequim, bielas e pistões -------------------------------------------------
  const engine = part('engine');
  const block = put(engine, roundedBox(0.2, 0.25, 0.46, 0.03), glass(C.shell, 0.13), [
    EX,
    0.5,
    0.15,
  ]);
  const sump = put(engine, roundedBox(0.19, 0.12, 0.42, 0.035), glass(C.shell, 0.2), [
    EX,
    0.315,
    0.15,
  ]);
  block.userData.ghost = sump.userData.ghost = true;
  const steel = solid(C.metal, 0.85, 0.24);
  const darkSteel = solid(C.dark, 0.7, 0.4);
  const crank = new THREE.Group();
  crank.position.set(EX, CRANK_Y, 0);
  engine.add(crank);
  put(crank, alongZ(cyl(0.017, 0.5)), steel, [0, 0, 0.15]);
  const pulley = put(crank, alongZ(cyl(0.055, 0.025)), darkSteel, [0, 0, 0.415]);
  pulley.userData.pulley = true;
  put(crank, alongZ(cyl(0.12, 0.018, 48)), darkSteel, [0, 0, -0.095]);

  const pistons: { rod: THREE.Mesh; piston: THREE.Mesh; n: number }[] = [];
  const chambers: { mat: THREE.MeshBasicMaterial; mesh: THREE.Mesh; n: number }[] = [];
  const jackets: THREE.MeshStandardMaterial[] = [];
  for (let n = 1; n <= 4; n++) {
    // Moentes: 1 e 4 juntos, 2 e 3 opostos.
    const sign = n === 1 || n === 4 ? 1 : -1;
    put(crank, alongZ(cyl(0.015, 0.045)), steel, [0, sign * CRANK_RADIUS, cylZ(n)]);
    for (const dz of [-0.028, 0.028]) {
      put(crank, roundedBox(0.045, 0.125, 0.011, 0.018), darkSteel, [0, 0, cylZ(n) + dz]);
    }
    const rod = put(engine, roundedBox(0.018, ROD_LENGTH, 0.014, 0.004), steel);
    const piston = put(engine, cyl(BORE - 0.002, 0.045, 36), solid(0xe4e8ff, 0.8, 0.22));
    pistons.push({ rod, piston, n });
    const jacket = glass(C.neutral, 0.2);
    jackets.push(jacket);
    put(engine, new THREE.CylinderGeometry(BORE + 0.005, BORE + 0.005, 0.14, 36, 1, true), jacket, [
      EX,
      DECK_Y - 0.07,
      cylZ(n),
    ]).userData.ghost = true;
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = put(engine, cyl(BORE - 0.003, 1, 32), mat, [EX, DECK_Y, cylZ(n)]);
    mesh.userData.ghost = true;
    chambers.push({ mat, mesh, n });
  }

  // ---- Cabeçote, comandos e válvulas -----------------------------------------------------------
  const head = part('camshaft', [0, 0.2, 0]);
  put(head, roundedBox(0.2, 0.085, 0.44, 0.02), glass(C.shell, 0.16), [
    EX,
    0.675,
    0.15,
  ]).userData.ghost = true;
  put(head, roundedBox(0.19, 0.05, 0.44, 0.022), glass(0x7f8bff, 0.24), [
    EX,
    0.755,
    0.15,
  ]).userData.ghost = true;
  const cams: THREE.Group[] = [];
  const valves: { mesh: THREE.Group; n: number; stroke: 'INTAKE' | 'EXHAUST' }[] = [];
  for (const stroke of ['INTAKE', 'EXHAUST'] as const) {
    const dx = stroke === 'INTAKE' ? 0.042 : -0.042;
    const cam = new THREE.Group();
    cam.position.set(EX + dx, 0.738, 0);
    head.add(cam);
    cams.push(cam);
    put(cam, alongZ(cyl(0.008, 0.46)), steel, [0, 0, 0.16]);
    put(cam, alongZ(cyl(0.038, 0.014, 32)), darkSteel, [0, 0, 0.39]);
    for (let n = 1; n <= 4; n++) {
      // O ressalto aponta para baixo no meio da abertura da válvula; o comando gira a meia volta.
      const mid = stroke === 'EXHAUST' ? 1.5 * Math.PI : 2.5 * Math.PI;
      const openAt = FIRING_ORDER.indexOf(n as 1 | 2 | 3 | 4) * Math.PI + mid;
      for (const dz of [-0.019, 0.019]) {
        const lobe = new THREE.Group();
        put(lobe, alongZ(cyl(0.013, 0.012, 20)), steel);
        put(lobe, alongZ(cyl(0.008, 0.012, 16)), steel, [0, -0.012, 0]);
        lobe.position.z = cylZ(n) + dz;
        lobe.rotation.z = openAt / 2;
        cam.add(lobe);
        const v = new THREE.Group();
        put(v, cyl(0.0035, 0.085, 10), steel, [0, 0.0425, 0]);
        put(v, cyl(0.014, 0.006, 20, 0.006), steel);
        v.position.set(EX + dx * 0.5, DECK_Y + 0.004, cylZ(n) + dz);
        v.rotation.z = stroke === 'INTAKE' ? -0.2 : 0.2;
        head.add(v);
        valves.push({ mesh: v, n, stroke });
      }
    }
  }
  // Corrente do comando.
  const chain = put(head, tube([[EX - 0.042, 0.777, 0.39], [EX + 0.042, 0.777, 0.39], [EX + 0.08, 0.735, 0.39], [EX + 0.03, 0.42, 0.39], [EX - 0.03, 0.42, 0.39], [EX - 0.08, 0.735, 0.39], [EX - 0.042, 0.777, 0.39]], 0.0045, 80), darkSteel); // prettier-ignore
  chain.name = 'chain';

  // ---- Vela + bobina e bico de cada cilindro -----------------------------------------------------
  const sparks: { mesh: THREE.Mesh; n: number }[] = [];
  for (let n = 1; n <= 4; n++) {
    const p = part(`cyl${n}` as PartId, [0, 0.46, 0]);
    const z = cylZ(n);
    put(p, roundedBox(0.045, 0.034, 0.034, 0.008), solid(0x39407f, 0.2, 0.5), [EX, 0.812, z]);
    put(p, cyl(0.011, 0.09, 16), solid(0x39407f, 0.2, 0.5), [EX, 0.755, z]);
    put(p, cyl(0.0085, 0.05, 16), solid(0xffffff, 0.05, 0.3), [EX, 0.692, z]);
    put(p, cyl(0.0105, 0.014, 6), solid(C.metal, 0.9, 0.2), [EX, 0.664, z]);
    put(p, cyl(0.0065, 0.03, 12), solid(C.metal, 0.9, 0.2), [EX, 0.644, z]);
    const spark = put(
      p,
      new THREE.SphereGeometry(0.011, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff1d8 }),
      [EX, DECK_Y, z],
    );
    sparks.push({ mesh: spark, n });

    const inj = part(`inj${n}` as PartId, [0.17, 0.26, 0]);
    const g = new THREE.Group();
    g.position.set(EX + 0.118, 0.7, z);
    g.rotation.z = -0.75;
    inj.add(g);
    put(g, cyl(0.0095, 0.045, 16), solid(C.fuel, 0.35, 0.4));
    put(g, cyl(0.0055, 0.03, 12), solid(C.metal, 0.9, 0.2), [0, -0.034, 0]);
    put(g, roundedBox(0.018, 0.02, 0.016, 0.004), solid(0x39407f, 0.2, 0.5), [0.012, 0.01, 0]);
  }

  // ---- Admissão ------------------------------------------------------------------------------
  const intake = part('intake', [0.36, 0.05, 0]);
  const plastic = () => solid(0x5964c4, 0.15, 0.5);
  put(intake, alongZ(cyl(0.04, 0.4, 24)), plastic(), [EX + 0.25, 0.64, 0.15]);
  for (let n = 1; n <= 4; n++) {
    put(intake, tube([[EX + 0.25, 0.66, cylZ(n)], [EX + 0.24, 0.72, cylZ(n)], [EX + 0.17, 0.725, cylZ(n)], [EX + 0.1, 0.675, cylZ(n)]], 0.02, 28), plastic()); // prettier-ignore
  }
  const throttle = part('throttle', [0.36, 0.1, -0.16]);
  put(throttle, alongZ(cyl(0.036, 0.06, 28)), solid(C.metal, 0.85, 0.3), [EX + 0.25, 0.64, -0.085]);
  put(throttle, roundedBox(0.05, 0.06, 0.04), plastic(), [EX + 0.25, 0.69, -0.085]);
  const airFilter = part('airFilter', [0.2, 0.3, -0.3]);
  put(airFilter, roundedBox(0.24, 0.15, 0.2, 0.025), glass(0x7f8bff, 0.35), [
    EX + 0.14,
    0.76,
    -0.34,
  ]);
  for (let i = 0; i < 7; i++) {
    put(airFilter, roundedBox(0.012, 0.09, 0.15, 0.004), solid(C.fuel, 0.05, 0.8), [
      EX + 0.05 + i * 0.03,
      0.75,
      -0.34,
    ]);
  }
  const air = [link([[EX + 0.24, 0.75, -0.26], [EX + 0.25, 0.72, -0.2], [EX + 0.25, 0.64, -0.12]], 0.03, C.cold, 3)]; // prettier-ignore

  // ---- Escape --------------------------------------------------------------------------------
  const exhaust = part('exhaust', [-0.34, 0.02, 0]);
  const hotMetal = solid(0xb39ac9, 0.8, 0.35);
  for (let n = 1; n <= 4; n++) {
    put(exhaust, tube([[EX - 0.1, 0.67, cylZ(n)], [EX - 0.17, 0.655, cylZ(n)], [EX - 0.21, 0.6, 0.15 + (cylZ(n) - 0.15) * 0.3], [EX - 0.21, 0.55, 0.15]], 0.0165, 28), hotMetal); // prettier-ignore
  }
  const o2Sensor = (id: PartId, at: V3, explode: V3) => {
    const g = part(id, explode);
    const s = new THREE.Group();
    s.position.set(...at);
    s.rotation.z = 1.15;
    g.add(s);
    put(s, cyl(0.009, 0.05, 14), solid(C.metal, 0.9, 0.2));
    put(s, cyl(0.013, 0.014, 6), solid(C.fuel, 0.7, 0.3), [0, 0.012, 0]);
    put(s, cyl(0.007, 0.05, 12), solid(0x39407f, 0.2, 0.5), [0, 0.05, 0]);
  };
  o2Sensor('o2Front', [EX - 0.255, 0.545, 0.15], [-0.52, 0.12, 0]);
  o2Sensor('o2Rear', [EX - 0.265, 0.3, 0.15], [-0.52, -0.02, 0]);
  const cat = part('catalyst', [-0.44, -0.04, 0]);
  const catShell = glass(0xd6c6ff, 0.34);
  put(cat, cyl(0.056, 0.13, 32), catShell, [EX - 0.21, 0.42, 0.15]);
  put(cat, cyl(0.056, 0.045, 32, 0.02), catShell, [EX - 0.21, 0.507, 0.15]);
  put(cat, cyl(0.02, 0.045, 32, 0.056), catShell, [EX - 0.21, 0.333, 0.15]);
  // Colmeia de cerâmica.
  const comb = new THREE.InstancedMesh(cyl(0.0052, 0.115, 6), solid(C.fuel, 0.2, 0.6), 61);
  let k = 0;
  for (let q = -4; q <= 4; q++) {
    for (let r = Math.max(-4, -q - 4); r <= Math.min(4, -q + 4); r++) {
      const m = new THREE.Matrix4().setPosition(
        EX - 0.21 + 0.0113 * (q + r / 2),
        0.42,
        0.15 + 0.0098 * r,
      );
      comb.setMatrixAt(k++, m);
    }
  }
  cat.add(comb);
  const gases = [
    link([[EX - 0.21, 0.31, 0.15], [EX - 0.26, 0.24, 0.13], [0.9, 0.19, 0.05], [0, 0.185, 0], [-1.1, 0.2, 0.05], [-1.5, 0.27, 0.12]], 0.022, C.ember, 16), // prettier-ignore
    link(
      [
        [-1.72, 0.3, 0.42],
        [-1.95, 0.29, 0.5],
        [-2.22, 0.27, 0.52],
      ],
      0.02,
      C.ember,
      3,
    ),
  ];
  const muffler = part('muffler');
  const can = put(
    muffler,
    alongZ(cyl(0.095, 0.5, 32)),
    solid(0xb39ac9, 0.8, 0.35),
    [-1.62, 0.3, 0.27],
  );
  can.scale.set(1.25, 0.8, 1);

  // ---- Arrefecimento ---------------------------------------------------------------------------
  const radiator = part('radiator', [0.32, 0.02, 0]);
  const core = glass(C.neutral, 0.42);
  put(radiator, roundedBox(0.035, 0.36, 0.66, 0.01), core, [1.96, 0.5, 0]);
  const fin = solid(C.metal, 0.7, 0.4);
  for (let i = 0; i < 9; i++) put(radiator, roundedBox(0.04, 0.007, 0.64, 0.003), fin, [1.96, 0.35 + i * 0.0375, 0]); // prettier-ignore
  for (const z of [-0.34, 0.34]) put(radiator, roundedBox(0.05, 0.38, 0.035), plastic(), [1.96, 0.5, z]); // prettier-ignore
  const fan = new THREE.Group();
  fan.position.set(1.9, 0.5, 0);
  radiator.add(fan);
  put(
    radiator,
    new THREE.TorusGeometry(0.15, 0.007, 8, 48).rotateY(Math.PI / 2),
    plastic(),
    [1.9, 0.5, 0],
  );
  put(fan, alongX(cyl(0.03, 0.03)), plastic());
  for (let i = 0; i < 7; i++) {
    const blade = put(
      fan,
      roundedBox(0.006, 0.115, 0.05, 0.003).rotateY(0.6).translate(0, 0.085, 0),
      plastic(),
    );
    blade.rotation.x = (i * Math.PI * 2) / 7;
  }
  const thermostat = part('thermostat', [0.1, 0.24, -0.2]);
  put(thermostat, roundedBox(0.055, 0.05, 0.055, 0.015), solid(C.metal, 0.8, 0.3), [
    EX + 0.03,
    0.68,
    -0.1,
  ]);
  put(thermostat, cyl(0.008, 0.045, 14), solid(C.fuel, 0.6, 0.3), [EX + 0.03, 0.725, -0.1]);
  const pump = part('waterPump', [0.1, -0.02, 0.24]);
  put(pump, alongZ(cyl(0.045, 0.035)), solid(C.metal, 0.8, 0.3), [EX + 0.075, 0.53, 0.4]);
  put(pump, alongZ(cyl(0.034, 0.018)), solid(C.dark, 0.7, 0.4), [EX + 0.075, 0.53, 0.43]);
  const hot = link([[EX + 0.05, 0.69, -0.11], [EX + 0.16, 0.6, -0.2], [1.8, 0.64, -0.28], [1.94, 0.64, -0.28]], 0.019, C.neutral, 7); // prettier-ignore
  const cold = link([[1.94, 0.37, 0.28], [1.78, 0.36, 0.33], [EX + 0.16, 0.45, 0.38], [EX + 0.09, 0.53, 0.4]], 0.019, C.neutral, 7); // prettier-ignore

  // ---- Elétrica --------------------------------------------------------------------------------
  const battery = part('battery', [-0.12, 0.3, -0.28]);
  put(battery, roundedBox(0.19, 0.17, 0.24, 0.012), glass(0x7f8bff, 0.42), [1.22, 0.72, -0.5]);
  put(battery, roundedBox(0.2, 0.025, 0.25, 0.01), plastic(), [1.22, 0.815, -0.5]);
  const cells: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const m = solid(C.ok, 0.1, 0.5);
    cells.push(m);
    put(battery, roundedBox(0.15, 0.13, 0.026, 0.004), m, [1.22, 0.715, -0.592 + i * 0.037]);
  }
  put(battery, cyl(0.011, 0.03), solid(C.fault, 0.5, 0.4), [1.27, 0.84, -0.42]);
  put(battery, cyl(0.011, 0.03), solid(C.metal, 0.8, 0.3), [1.27, 0.84, -0.58]);
  const alternator = part('alternator', [0.22, -0.1, 0.24]);
  put(alternator, alongZ(cyl(0.055, 0.09, 32)), solid(C.metal, 0.8, 0.3), [EX + 0.15, 0.42, 0.33]);
  put(alternator, alongZ(cyl(0.03, 0.025, 28)), solid(C.dark, 0.7, 0.4), [EX + 0.15, 0.42, 0.415]);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    put(alternator, alongZ(cyl(0.005, 0.094, 8)), solid(C.fuel, 0.6, 0.4), [
      EX + 0.15 + Math.cos(a) * 0.052,
      0.42 + Math.sin(a) * 0.052,
      0.33,
    ]);
  }
  const belt = link([[EX, 0.345, 0.42], [EX + 0.15, 0.39, 0.42], [EX + 0.182, 0.42, 0.42], [EX + 0.15, 0.452, 0.42], [EX + 0.075, 0.567, 0.42], [EX + 0.04, 0.53, 0.42], [EX - 0.05, 0.42, 0.42], [EX, 0.345, 0.42]], 0.005, C.neutral, 14); // prettier-ignore
  const ecu = part('ecu', [-0.3, 0.34, -0.1]);
  put(ecu, roundedBox(0.14, 0.03, 0.17), solid(C.metal, 0.8, 0.35), [1.13, 0.86, -0.2]);
  for (let i = 0; i < 6; i++) put(ecu, roundedBox(0.12, 0.012, 0.008, 0.002), solid(C.dark, 0.7, 0.4), [1.13, 0.88, -0.26 + i * 0.024]); // prettier-ignore
  const obd = part('obdPort');
  put(obd, roundedBox(0.03, 0.03, 0.075), solid(C.cold, 0.2, 0.4), [0.66, 0.5, -0.42]);
  const signal = link([[1.08, 0.86, -0.2], [0.95, 0.82, -0.3], [0.8, 0.66, -0.4], [0.67, 0.5, -0.42]], 0.006, C.cold, 5); // prettier-ignore
  const power = link([[1.27, 0.86, -0.42], [1.35, 0.8, -0.25], [EX + 0.17, 0.52, 0.02], [EX + 0.15, 0.46, 0.28]], 0.006, C.fuel, 8); // prettier-ignore

  // ---- Sensores pequenos -------------------------------------------------------------------------
  const sensor = (id: PartId, at: V3, explode: V3) => {
    const g = part(id, explode);
    put(g, cyl(0.012, 0.035, 14), solid(C.fuel, 0.5, 0.35), at);
    put(g, roundedBox(0.026, 0.018, 0.02, 0.005), solid(0x39407f, 0.2, 0.5), [
      at[0],
      at[1] + 0.024,
      at[2],
    ]);
  };
  sensor('camSensor', [EX - 0.05, 0.8, 0.34], [-0.12, 0.42, 0.14]);
  sensor('crankSensor', [EX - 0.12, 0.38, -0.05], [-0.24, -0.12, -0.12]);
  sensor('knockSensor', [EX + 0.112, 0.53, 0.2], [0.2, -0.06, 0]);

  // ---- Câmbio, combustível e o resto do carro ------------------------------------------------------
  const gearbox = part('gearbox', [0, -0.02, -0.3]);
  const bell = glass(0xa9b4ff, 0.24);
  put(gearbox, alongZ(cyl(0.135, 0.09, 36, 0.105)), bell, [EX, 0.42, -0.155]);
  put(gearbox, roundedBox(0.23, 0.25, 0.24, 0.05), bell, [EX - 0.01, 0.4, -0.31]);
  const gears: THREE.Mesh[] = [];
  for (const [x, y, z, r] of [
    [0, 0.42, -0.25, 0.075],
    [0, 0.42, -0.29, 0.055],
    [-0.085, 0.33, -0.25, 0.045],
    [-0.085, 0.33, -0.29, 0.064],
    [0, 0.42, -0.34, 0.066],
    [-0.085, 0.33, -0.34, 0.053],
  ] as const) {
    // prettier-ignore
    const g = put(gearbox, alongZ(cyl(r, 0.022, 18)), steel.clone(), [EX + x, y, z]);
    for (let i = 0; i < 12; i++) {
      const tooth = new THREE.Mesh(roundedBox(0.012, 0.012, 0.022, 0.002), g.material);
      const a = (i * Math.PI) / 6;
      tooth.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      tooth.rotation.z = a;
      g.add(tooth);
    }
    gears.push(g);
  }
  const axle = solid(C.metal, 0.85, 0.3);
  put(gearbox, alongZ(cyl(0.014, 0.42)), axle, [1.36, 0.315, 0.5]);
  put(gearbox, alongZ(cyl(0.014, 0.3)), axle, [1.36, 0.315, -0.55]);

  const tank = part('fuelTank');
  put(tank, roundedBox(0.52, 0.21, 0.92, 0.05), glass(0x7f8bff, 0.24), [-0.82, 0.32, 0]);
  const fuelMat = solid(C.fuel, 0.05, 0.4);
  const fuel = put(tank, roundedBox(0.48, 0.17, 0.88, 0.035).translate(0, 0.085, 0), fuelMat, [-0.82, 0.235, 0]); // prettier-ignore
  put(tank, cyl(0.035, 0.16), solid(C.metal, 0.8, 0.3), [-0.82, 0.35, 0.1]);
  const petrol = link([[-0.82, 0.44, 0.1], [-0.5, 0.25, 0.3], [0.4, 0.23, 0.32], [1.0, 0.3, 0.32], [1.2, 0.68, 0.28], [EX + 0.12, 0.735, 0.38], [EX + 0.13, 0.735, 0.15], [EX + 0.13, 0.735, -0.02]], 0.008, C.fuel, 26); // prettier-ignore
  const evap = part('evap');
  put(evap, cyl(0.055, 0.15), solid(0x5964c4, 0.15, 0.5), [-1.24, 0.34, -0.3]);

  const wheel = part('airbag');
  const steering = new THREE.Group();
  steering.position.set(0.5, 0.86, -0.36);
  steering.rotation.z = 0.42;
  wheel.add(steering);
  put(steering, new THREE.TorusGeometry(0.175, 0.013, 12, 48).rotateY(Math.PI / 2), plastic());
  put(steering, alongX(cyl(0.062, 0.05, 28)), plastic());
  put(steering, roundedBox(0.02, 0.03, 0.33, 0.01), plastic());
  const pedal = part('pedal');
  const plate = put(pedal, roundedBox(0.016, 0.15, 0.05, 0.007), solid(C.metal, 0.8, 0.3), [0.84, 0.36, -0.24]); // prettier-ignore
  plate.rotation.z = -0.5;
  const abs = part('abs', [-0.2, 0.2, 0.3]);
  put(abs, roundedBox(0.1, 0.1, 0.1), solid(C.metal, 0.8, 0.35), [1.14, 0.66, 0.5]);
  put(abs, alongX(cyl(0.035, 0.07)), solid(C.dark, 0.7, 0.4), [1.06, 0.66, 0.5]);

  const coldColor = new THREE.Color(C.cold);
  const hotColor = new THREE.Color(C.hot);
  const neutral = new THREE.Color(C.neutral);
  const tint = new THREE.Color();
  const gas = {
    POWER: new THREE.Color(0xff8a3c),
    EXHAUST: new THREE.Color(0x8b6f9e),
    INTAKE: new THREE.Color(C.cold),
    COMPRESSION: new THREE.Color(0x7a6bff),
  };
  const bump = (m: THREE.ShaderMaterial, by: number) => {
    const u = m.uniforms.uPhase as { value: number };
    u.value = (u.value + by) % 1;
  };

  const update = (i: MachineInput) => {
    crank.rotation.z = -i.crank;
    for (const { rod, piston, n } of pistons) {
      const a = cylinderAngle(n, i.crank);
      const h = pistonHeight(a);
      piston.position.set(EX, CRANK_Y + h + 0.012, cylZ(n));
      const px = CRANK_RADIUS * Math.sin(a);
      const py = CRANK_RADIUS * Math.cos(a);
      rod.position.set(EX + px / 2, CRANK_Y + (h + py) / 2, cylZ(n));
      rod.rotation.z = Math.atan2(px, h - py);
    }
    for (const { mat, mesh, n } of chambers) {
      const a = cylinderAngle(n, i.crank);
      const crown = CRANK_Y + pistonHeight(a) + 0.0345;
      const height = Math.max(0.003, DECK_Y - crown);
      mesh.scale.y = height;
      mesh.position.y = crown + height / 2;
      const stroke = strokeOf(a);
      const dead = i.misfire.includes(n) && (stroke === 'POWER' || stroke === 'EXHAUST');
      mat.color.copy(dead ? neutral : gas[stroke]);
      const burn = stroke === 'POWER' ? 1.25 * Math.exp(-a * 0.75) + 0.2 : 0.3;
      mat.opacity =
        (dead ? 0.1 : Math.min(1, burn)) *
        (1 - i.explode * 0.35) *
        (i.spotlight === n ? 1 : (parts.get('engine')?.shown ?? 1));
    }
    for (const { mesh, n } of sparks) {
      const a = cylinderAngle(n, i.crank);
      const near = Math.min(a, 4 * Math.PI - a);
      mesh.visible = i.turnsPerSecond > 0 && !i.misfire.includes(n) && near < 0.35;
      mesh.scale.setScalar(1.6 - near * 2);
    }
    for (const { mesh, n, stroke } of valves) {
      mesh.position.y = DECK_Y + 0.004 - 0.011 * valveLift(cylinderAngle(n, i.crank), stroke);
    }
    for (const c of cams) c.rotation.z = -i.crank / 2;
    gears.forEach(
      (g, j) => (g.rotation.z = (j === 2 || j === 3 || j === 5 ? 1 : -1) * i.crank * 0.7),
    );

    // Temperatura: azul frio, coral quente; sem leitura, cor neutra.
    if (i.heat === null) tint.copy(neutral);
    else tint.copy(coldColor).lerp(hotColor, i.heat);
    (hot.uniforms.uColor as { value: THREE.Color }).value.copy(tint);
    for (const j of jackets) {
      j.color.copy(tint);
      j.emissive.copy(tint).multiplyScalar(0.25 + (i.heat ?? 0) * 0.35);
    }
    core.color.copy(tint);
    core.emissive.copy(tint).multiplyScalar(0.18 + (i.heat ?? 0) * 0.3);
    (cold.uniforms.uColor as { value: THREE.Color }).value
      .copy(tint)
      .lerp(i.heat === null ? neutral : coldColor, i.heat !== null && i.heat > 0.85 ? 0.15 : 0.55);

    cells.forEach((m, j) => {
      const on = i.charge !== null && i.charge * 6 > j + 0.2;
      m.color.set(i.charge === null ? C.neutral : on ? (i.charge < 0.5 ? C.fuel : C.ok) : 0x2a3078);
      m.emissive.copy(m.color).multiplyScalar(on ? 0.4 : 0.04);
    });
    fuel.visible = i.fuel !== null;
    fuel.scale.y = Math.max(0.03, i.fuel ?? 0);

    const flow = i.dt * Math.min(3, i.turnsPerSecond);
    for (const m of [...air, ...gases, hot, cold, belt, petrol, power]) bump(m, flow * 0.9);
    bump(signal, i.dt * 0.7);
    fan.rotation.x += i.dt * ((i.heat ?? 0) > 0.6 ? 9 : 1.5) * Math.min(1, i.turnsPerSecond * 3);
  };

  // Coleta dos materiais e do ponto de cada peça, com tudo na posição montada.
  update({ dt: 0, crank: 0.6, turnsPerSecond: 0, heat: null, charge: null, fuel: null, misfire: [], explode: 0, spotlight: null }); // prettier-ignore
  root.updateMatrixWorld(true);
  for (const p of parts.values()) {
    const seen = new Map<THREE.Material, THREE.Material>();
    p.group.traverse((o) => {
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (!mesh.isMesh) return;
      // Cada peça tem os próprios materiais: destacar uma não mexe nas outras.
      const animated = [...cells, ...jackets, ...chambers.map((c) => c.mat), core].includes(mesh.material as never); // prettier-ignore
      const own = seen.get(mesh.material) ?? (animated ? mesh.material : mesh.material.clone());
      if (!seen.has(mesh.material)) {
        seen.set(mesh.material, own);
        if (!chambers.some((c) => c.mat === own)) {
          p.materials.push({ material: own, opacity: own.opacity, transparent: own.transparent });
        }
      }
      mesh.material = own;
    });
    new THREE.Box3().setFromObject(p.group).getCenter(p.anchor);
  }
  parts.get('engine')?.anchor.set(EX, 0.48, 0.15);
  parts.get('gearbox')?.anchor.set(EX, 0.4, -0.3);
  parts.get('camshaft')?.anchor.set(EX, 0.74, 0.15);
  return { root, parts, links, update };
}
