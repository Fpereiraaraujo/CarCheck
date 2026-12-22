import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { shownTurnsPerSecond } from '../src/cycle';
import type { PartId } from '../src/parts';
import { EMPTY_XRAY_STATE, type Quality, type XrayEvent, type XrayState } from '../src/state';
import { SYSTEM_PARTS, systemOf, type SystemId } from '../src/systems';
import type { VehicleShape } from '../src/vehicle';
import { BODIES, type BodySpec } from './bodies';
import { buildBody, type Body } from './body';
import { disposeTree, type Part } from './kit';
import { buildMachine, type Machine } from './machine';
import { C, haloTexture } from './materials';
import { EngineSound } from './sound';

interface Shot {
  target: THREE.Vector3;
  /** Volta ao redor do carro (0 = de frente) e altura, em radianos. */
  yaw: number;
  pitch: number;
  /** Raio do que precisa caber na tela, em metros. */
  size: number;
  /** Largura em relação à altura: o carro é comprido e gira, então precisa de mais folga. */
  wide?: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const carShot = ({ view }: BodySpec): Shot => ({
  target: v(view.x, view.y, 0),
  yaw: 0.62,
  pitch: 0.34,
  size: view.size,
  wide: view.wide,
});
const ENGINE: Shot = { target: v(1.5, 0.57, 0.0), yaw: 0.5, pitch: 0.5, size: 0.5 };
const EXPLODED: Shot = { target: v(1.52, 0.68, 0.0), yaw: 0.7, pitch: 0.3, size: 0.88 };

/** De onde olhar as peças que ficam escondidas de frente. */
const PART_YAW: Partial<Record<PartId, number>> = {
  exhaust: 2.5,
  o2Front: 2.5,
  o2Rear: 2.5,
  catalyst: 2.5,
  muffler: 2.4,
  fuelTank: 2.1,
  evap: -2.2,
  battery: -0.7,
  gearbox: -0.75,
  ecu: -0.8,
  obdPort: -2.2,
  pedal: -2.2,
  airbag: -2.2,
  crankSensor: -2.4,
  airFilter: -0.55,
  throttle: -0.45,
  mafSensor: -0.45,
  turbo: 2.6,
  exhaustPipe: 2.3,
  fuelPump: 2.1,
  fuelFilter: 2.0,
  fuelLine: 1.9,
  clutch: -0.75,
  differential: -0.9,
  halfShafts: 0.35,
  starter: -0.5,
  harness: -0.9,
  wheels: 0.9,
  brakes: 0.75,
  wheelSensors: 2.4,
  suspension: 0.8,
};
const PART_SIZE: Partial<Record<PartId, number>> = {
  engine: 0.42,
  camshaft: 0.36,
  gearbox: 0.42,
  radiator: 0.62,
  fuelTank: 0.8,
  muffler: 0.55,
  wheels: 0.6,
  intake: 0.42,
  exhaust: 0.4,
  head: 0.36,
  pistons: 0.34,
  rods: 0.36,
  crankshaft: 0.38,
  valves: 0.28,
  oilPan: 0.36,
  exhaustPipe: 1.5,
  fuelLine: 1.3,
  hoses: 0.5,
  harness: 0.6,
  halfShafts: 0.7,
  suspension: 0.42,
};
/** Peças em vários lugares do carro: o enquadramento usa a âncora, não o meio delas. */
const SYSTEM_VIEW: Record<SystemId, { yaw: number; pitch: number }> = {
  engine: { yaw: 0.5, pitch: 0.35 },
  air: { yaw: -0.35, pitch: 0.45 },
  fuel: { yaw: 1.25, pitch: 0.5 },
  cooling: { yaw: 0.45, pitch: 0.4 },
  exhaust: { yaw: 2.2, pitch: 0.4 },
  electrical: { yaw: -0.9, pitch: 0.45 },
  transmission: { yaw: -0.6, pitch: 0.4 },
  chassis: { yaw: 0.7, pitch: 0.4 },
};

/** Resolução máxima, quadros por segundo e brilhos de cada nível. */
const QUALITY: Record<Quality, { ratio: number; fps: number }> = {
  low: { ratio: 1, fps: 30 },
  medium: { ratio: 1.75, fps: 60 },
  high: { ratio: 2.5, fps: 60 },
};

const ENGINE_LABELS: readonly PartId[] = [
  'cyl1',
  'camshaft',
  'intake',
  'radiator',
  'gearbox',
  'alternator',
  'battery',
  'catalyst',
];
const IN_FRONT: ReadonlySet<PartId> = new Set([
  'radiator',
  'fan',
  'reservoir',
  'intake',
  'airbag',
  'wheels',
  'brakes',
  'suspension',
]);
/** Peças grandes e translúcidas: a que está dentro ou atrás ganha o toque. */
const GHOSTS: ReadonlySet<PartId> = new Set(['engine', 'head', 'oilPan', 'wheels', 'hoses']);
const CAR_LABELS: readonly PartId[] = ['engine', 'battery', 'fuelTank', 'catalyst'];

/** Enquadra as âncoras de um sistema. */
function systemShot(system: SystemId, parts: ReadonlyMap<PartId, Part>, body: BodySpec): Shot {
  const box = new THREE.Box3();
  for (const id of SYSTEM_PARTS[system]) {
    const p = parts.get(id);
    if (p) box.expandByPoint(p.anchor);
  }
  // As rodas de trás são a mesma peça que as da frente.
  if (system === 'chassis') box.expandByPoint(v(body.wheel.rear, body.wheel.y, -body.wheel.z));
  const size = box.getSize(v(0, 0, 0)).length() / 2 + 0.2;
  return {
    target: box.getCenter(v(0, 0, 0)),
    ...SYSTEM_VIEW[system],
    size: Math.max(0.55, size),
    wide: 1.15,
  };
}

export interface Xray {
  set(patch: Partial<XrayState>): void;
  labels(names: Partial<Record<PartId, string>>): void;
  /** Congela o tempo e desenha um quadro (prints e testes). */
  still(seconds: number): void;
  readonly parts: ReadonlyMap<PartId, Part>;
  /** Objetos na memória da placa de vídeo (testes de vazamento). */
  memory(): { geometries: number; textures: number };
  dispose(): void;
}

export function createXray(host: HTMLElement, emit: (e: XrayEvent) => void): Xray {
  const started = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  let ratio = Math.min(QUALITY[EMPTY_XRAY_STATE.quality].ratio, devicePixelRatio);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
  host.append(canvas);
  const overlay = document.createElement('div');
  overlay.className = 'xray-labels';
  host.append(overlay);

  const scene = new THREE.Scene();
  scene.background = backdrop();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xe6eaff, 1.7);
  key.position.set(3, 5, 3);
  const warm = new THREE.DirectionalLight(0xff7a7c, 1.1);
  warm.position.set(-3, 1.5, -4);
  scene.add(key, warm);

  const ground = floor();
  scene.add(ground);
  const shade = (ground.getObjectByName('shade') as THREE.Mesh).material as THREE.Material;
  let spec!: BodySpec;
  let body!: Body;
  let machine!: Machine;
  let built!: VehicleShape;
  /** Troca de carroceria ou de motor: monta de novo e libera o anterior. */
  const build = (shape: VehicleShape) => {
    if (body) disposeTree(body.root);
    if (machine) disposeTree(machine.root);
    built = shape;
    spec = BODIES[shape.body];
    body = buildBody(spec);
    machine = buildMachine(shape, spec);
    ground.position.y = spec.wheel.y - spec.wheel.radius - 0.002;
    scene.add(body.root, machine.root);
  };
  build(EMPTY_XRAY_STATE.shape);

  // Aro e brilho que marcam a falha por cima de tudo.
  const glowTex = haloTexture(false);
  const ringTex = haloTexture(true);
  const sprite = (map: THREE.Texture, color: number) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        color,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: false,
      }),
    );
    s.visible = false;
    s.renderOrder = 10;
    scene.add(s);
    return s;
  };
  const marks = Array.from({ length: 5 }, () => ({
    glow: sprite(glowTex, C.fault),
    ring: sprite(ringTex, C.ember),
  }));
  const chosen = sprite(ringTex, C.select);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const first = carShot(spec);
  const orbit = {
    target: first.target.clone(),
    yaw: first.yaw + 1.1,
    pitch: 0.42,
    size: 2.5,
    wide: 1.36,
  };
  const goal = { ...first, wide: first.wide ?? 1, target: first.target.clone() };
  let touched = 0;
  let state: XrayState = { ...EMPTY_XRAY_STATE };
  let names: Partial<Record<PartId, string>> = {};
  let crank = 0;
  let turns = 0;
  let explode = 0;
  let shell = 1;
  let paint = 1;
  let time = 0;
  let frozen = false;
  let heat: number | null = null;
  const sound = new EngineSound();

  const partAt = (p: Part, out = new THREE.Vector3()) =>
    out.copy(p.anchor).addScaledVector(p.explode, explode);

  const frame = () => {
    const f = state.focus ? machine.parts.get(state.focus) : null;
    let shot = state.system
      ? systemShot(state.system, machine.parts, spec)
      : state.exploded
        ? EXPLODED
        : state.view === 'engine'
          ? ENGINE
          : carShot(spec);
    if (f) {
      const at = f.anchor.clone();
      if (state.exploded) at.add(f.explode);
      const yaw = PART_YAW[f.id] ?? 0.5;
      shot = {
        target: at,
        yaw,
        pitch: f.id === 'fuelTank' ? 0.5 : 0.3,
        size: PART_SIZE[f.id] ?? 0.34,
      };
    }
    goal.target.copy(shot.target);
    goal.size = shot.size;
    goal.wide = shot.wide ?? 1;
    goal.pitch = shot.pitch;
    // Gira pelo caminho mais curto.
    const turn = Math.PI * 2;
    goal.yaw = shot.yaw + Math.round((orbit.yaw - shot.yaw) / turn) * turn;
    touched = 0;
  };

  // ---- Toque: girar, aproximar e escolher peça -------------------------------------------------
  const fingers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch = 0;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) moved = 0;
    pinch = spread();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    touched = time;
    if (fingers.size === 1) {
      goal.yaw -= dx * 0.008;
      goal.pitch = THREE.MathUtils.clamp(goal.pitch + dy * 0.006, -0.05, 1.45);
    } else {
      moved += 20;
      const s = spread();
      if (pinch && s) goal.size = THREE.MathUtils.clamp((goal.size * pinch) / s, 0.12, 3);
      pinch = s;
    }
  });
  const lift = (e: PointerEvent) => {
    const had = fingers.delete(e.pointerId);
    pinch = spread();
    if (had && e.type === 'pointerup' && fingers.size === 0 && moved < 9) {
      emit({ type: 'part', part: pick(e) });
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      touched = time;
      goal.size = THREE.MathUtils.clamp(goal.size * Math.exp(e.deltaY * 0.001), 0.12, 3);
    },
    { passive: false },
  );

  /** Fora do sistema isolado: não aparece nem recebe toque. */
  const hidden = (id: PartId) =>
    state.system !== null && state.focus !== id && systemOf(id) !== state.system;

  const ray = new THREE.Raycaster();
  const pick = (e: PointerEvent): PartId | null => {
    const box = canvas.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    // Peças pequenas primeiro: o dedo acerta o centro mais perto, sem precisar de mira.
    if (shell < 0.6) {
      let best: { id: PartId; d: number } | null = null;
      for (const p of machine.parts.values()) {
        if (GHOSTS.has(p.id) || p.id === 'camshaft' || hidden(p.id)) continue;
        const at = partAt(p).project(camera);
        const d = Math.hypot(((at.x + 1) / 2) * box.width - px, ((1 - at.y) / 2) * box.height - py);
        if (d < 20 && (!best || d < best.d)) best = { id: p.id, d };
      }
      if (best) return best.id;
    }
    ray.setFromCamera(
      new THREE.Vector2((px / box.width) * 2 - 1, 1 - (py / box.height) * 2),
      camera,
    );
    let ghost: PartId | null = null;
    for (const hit of ray.intersectObject(machine.root, true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.part) o = o.parent;
      if (!o) continue;
      const id = o.userData.part as PartId;
      if (hidden(id)) continue;
      if (!GHOSTS.has(id)) return id;
      ghost ??= id;
    }
    return ghost;
  };

  // ---- Nomes sobre as peças ----------------------------------------------------------------------
  const tags = new Map<PartId, HTMLElement>();
  /** Peças destacadas, as críticas primeiro. */
  const marked = () => [...new Set([...state.serious, ...state.faults])];
  const drawLabels = (w: number, h: number) => {
    const want: PartId[] = state.focus
      ? [state.focus]
      : [
          ...marked().slice(0, 2),
          ...(state.system
            ? SYSTEM_PARTS[state.system]
            : state.view === 'engine' || state.exploded
              ? ENGINE_LABELS
              : CAR_LABELS),
        ];
    for (const [id, el] of tags) if (!want.includes(id)) el.style.opacity = '0';
    const taken: { x0: number; x1: number; y: number }[] = [];
    for (const id of new Set(want)) {
      const p = machine.parts.get(id);
      const text = names[id];
      if (!p || !text) continue;
      let el = tags.get(id);
      if (!el) {
        el = document.createElement('span');
        overlay.append(el);
        tags.set(id, el);
      }
      if (el.textContent !== text) el.textContent = text;
      el.className = state.serious.includes(id)
        ? 'serious'
        : state.faults.includes(id)
          ? 'fault'
          : '';
      const at = partAt(p).project(camera);
      const x = ((at.x + 1) / 2) * w;
      const y = ((1 - at.y) / 2) * h - (state.focus ? 62 : 20);
      const half = el.offsetWidth / 2 + 4;
      const cx = THREE.MathUtils.clamp(x, half + 6, w - half - 6);
      const clash = taken.some(
        (t) => Math.abs(t.y - y) < 27 && t.x0 < cx + half && t.x1 > cx - half,
      );
      const off = at.z > 1 || x < 0 || x > w || y < 8 || y > h - 30;
      el.style.opacity = clash || off ? '0' : '1';
      el.style.transform = `translate(${cx.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      if (!clash && !off) taken.push({ x0: cx - half, x1: cx + half, y });
    }
  };

  // ---- Quadro ----------------------------------------------------------------------------------------
  let width = 0;
  let height = 0;
  const step = (dt: number) => {
    time += dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const isolated = state.system !== null;
    const inEngine = state.view === 'engine' || state.exploded || isolated || state.focus !== null;
    turns += (shownTurnsPerSecond(state.rpm) - turns) * ease(3);
    if (turns < 0.004) turns = 0;
    crank += dt * turns * Math.PI * 2;
    explode += ((state.exploded ? 1 : 0) - explode) * ease(4.5);
    shell += ((inEngine ? 0.13 : 1) - shell) * ease(4);
    const wantPaint = { full: 1, faint: 0.3, off: 0 }[state.shell];
    paint += (wantPaint - paint) * ease(5);
    const visible = shell * paint;
    const wantHeat =
      state.coolantC === null ? null : THREE.MathUtils.clamp((state.coolantC - 55) / 60, 0, 1);
    heat =
      wantHeat === null ? null : (heat ?? wantHeat) + (wantHeat - (heat ?? wantHeat)) * ease(2);

    const moving = state.effects && !reduced;
    if (moving && !frozen && fingers.size === 0 && !state.focus && time - touched > 2.5) {
      goal.yaw += dt * (inEngine ? 0.07 : 0.13);
    }
    const c = ease(3.4);
    orbit.target.lerp(goal.target, c);
    orbit.yaw += (goal.yaw - orbit.yaw) * ease(fingers.size ? 18 : 3.4);
    orbit.pitch += (goal.pitch - orbit.pitch) * ease(fingers.size ? 18 : 3.4);
    orbit.size += (goal.size - orbit.size) * ease(fingers.size ? 18 : 3.4);
    orbit.wide += (goal.wide - orbit.wide) * c;
    // A distância cresce em tela estreita para o carro caber na largura.
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = orbit.size / tan / Math.min(1, camera.aspect / orbit.wide);
    // Motor falhando treme meia volta sim, meia volta não.
    const shake = state.misfire.length && turns > 0 ? Math.sin(crank / 2) * 0.0035 : 0;
    machine.root.rotation.x = shake;
    camera.position.set(
      orbit.target.x + Math.cos(orbit.pitch) * Math.cos(orbit.yaw) * dist,
      orbit.target.y + Math.sin(orbit.pitch) * dist,
      orbit.target.z + Math.cos(orbit.pitch) * Math.sin(orbit.yaw) * dist,
    );
    camera.lookAt(orbit.target);
    camera.updateMatrixWorld();

    const spot = /^cyl([1-4])$/.exec(state.focus ?? '');
    machine.update({
      dt,
      crank,
      turnsPerSecond: turns,
      heat,
      charge:
        state.volts === null ? null : THREE.MathUtils.clamp((state.volts - 11.2) / 1.6, 0.05, 1),
      fuel: state.fuelPct === null ? null : THREE.MathUtils.clamp(state.fuelPct / 100, 0, 1),
      throttle:
        state.throttlePct === null ? null : THREE.MathUtils.clamp(state.throttlePct / 100, 0, 1),
      misfire: state.misfire,
      explode,
      spotlight: spot ? Number(spot[1]) : null,
    });

    const beat = moving ? 0.5 + 0.5 * Math.sin(time * 4.2) : 0.7;
    for (const p of machine.parts.values()) {
      const out = hidden(p.id);
      const lit = !state.focus || state.focus === p.id;
      // De perto, o que fica na frente dos pistões vira transparente.
      const veil = inEngine && !isolated && !state.focus && !state.exploded && IN_FRONT.has(p.id);
      // O motor continua visível em volta do cilindro em destaque.
      const rest = spot && p.id === 'engine' ? 0.5 : 0.16;
      // Desmontado, rodas e suspensão ficariam na frente do motor.
      const away = state.exploded && !isolated && !state.focus && systemOf(p.id) === 'chassis';
      p.shown += ((out || away ? 0 : lit ? (veil ? 0.3 : 1) : rest) - p.shown) * ease(5);
      p.group.visible = p.shown > 0.015;
      p.group.position.copy(p.explode).multiplyScalar(explode);
      const level = state.serious.includes(p.id) ? 2 : state.faults.includes(p.id) ? 1 : 0;
      for (const m of p.flows)
        (m.uniforms.uAlpha as { value: number }).value =
          (1 - explode) * (level ? 1.6 : 1) * p.shown;
      for (const { material: m, opacity, transparent } of p.materials) {
        const faded = p.shown < 0.985;
        m.opacity = opacity * p.shown;
        if (m.transparent !== (transparent || faded)) {
          m.transparent = transparent || faded;
          m.needsUpdate = true;
        }
        m.depthWrite = !transparent && p.shown > 0.6;
        // Só peças inteiras acendem; no motor, o aro já mostra o lugar.
        if (m instanceof THREE.MeshStandardMaterial && p.id !== 'engine') tintFault(m, level, beat);
      }
    }
    for (const m of body.shells)
      (m.uniforms.uAlpha as { value: number }).value = baseAlpha(m) * visible;
    for (const { material, opacity } of body.lines)
      material.opacity = opacity * paint * shell ** 1.6;
    body.root.visible = visible > 0.01;
    shade.opacity = 0.75 * shell;

    // Faixa de varredura na entrada.
    const scan = !moving ? 99 : 2.7 - time * 2.1;
    for (const m of body.shells)
      (m.uniforms.uScan as { value: number }).value = scan > -3 ? scan : 99;

    const list = marked();
    marks.forEach(({ glow, ring }, i) => {
      const id = list[i];
      const p = id ? machine.parts.get(id) : undefined;
      const on = p !== undefined && !hidden(p.id) && (!state.focus || state.focus === id);
      glow.visible = ring.visible = on;
      if (!p || !on) return;
      partAt(p, glow.position);
      const tone = state.serious.includes(p.id) ? C.fault : C.attention;
      glow.material.color.set(tone);
      ring.material.color.set(tone);
      ring.position.copy(glow.position);
      const s = 0.075 + beat * 0.02;
      glow.scale.setScalar(s * (state.focus ? 2.1 : 1.5));
      glow.material.opacity = state.focus ? 0.16 + beat * 0.12 : 0.4 + beat * 0.3;
      const wave = moving ? (time * 0.7) % 1 : 0.5;
      ring.scale.setScalar(0.03 + wave * (state.focus ? 0.17 : 0.1));
      ring.material.opacity = (1 - wave) * 0.9;
    });
    // Peça escolhida sem falha: aro azul parado, só para dizer qual é.
    const picked = state.focus ? machine.parts.get(state.focus) : undefined;
    chosen.visible = picked !== undefined && !list.includes(picked.id);
    if (picked) {
      partAt(picked, chosen.position);
      chosen.scale.setScalar(0.12);
      chosen.material.opacity = 0.35;
    }
  };
  const render = () => {
    renderer.render(scene, camera);
    drawLabels(width, height);
  };

  const resize = () => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();

  // Aparelho que não acompanha perde resolução aos poucos em vez de travar.
  let frames = 0;
  let since = performance.now();
  let last = since;
  let drawn = 0;
  let reported = 0;
  let loadMs = 0;
  const applyQuality = () => {
    ratio = Math.min(QUALITY[state.quality].ratio, devicePixelRatio);
    renderer.setPixelRatio(ratio);
    resize();
  };
  const measure = (now: number) => {
    // Voltou de uma pausa: a conta recomeça.
    if (now - drawn > 200) {
      frames = 0;
      since = now;
    }
    drawn = now;
    if (++frames < 45) return;
    const mean = (now - since) / frames;
    frames = 0;
    since = now;
    const limit = 1000 / QUALITY[state.quality].fps;
    if (mean > limit * 1.6 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.35);
      renderer.setPixelRatio(ratio);
      resize();
    }
    if (now - reported > 4000) {
      reported = now;
      emit({
        type: 'stats',
        fps: Math.round(1000 / mean),
        loadMs: Math.round(loadMs),
        pixelRatio: Math.round(ratio * 100) / 100,
      });
    }
  };
  renderer.setAnimationLoop((now) => {
    const elapsed = now - last;
    // Nível baixo desenha metade dos quadros; a folga evita perder um por arredondamento.
    if (elapsed < 1000 / QUALITY[state.quality].fps - 5) return;
    if (!frozen && !state.paused && !document.hidden) {
      measure(now);
      step(Math.min(0.05, elapsed / 1000));
      render();
      loadMs ||= performance.now() - started;
    }
    last = now;
  });
  const onVisibility = () => {
    if (document.hidden) sound.suspend();
    else if (state.sound) sound.resume();
  };
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', () =>
    emit({ type: 'error', message: 'webglcontextlost' }),
  );

  return {
    get parts() {
      return machine.parts;
    },
    set(patch) {
      const before = state;
      state = { ...state, ...patch };
      const { shape } = state;
      const rebuilt =
        shape.body !== built.body ||
        shape.cylinders !== built.cylinders ||
        shape.turbo !== built.turbo;
      if (rebuilt) build(shape);
      if (before.quality !== state.quality) applyQuality();
      if (
        rebuilt ||
        before.recenter !== state.recenter ||
        before.system !== state.system ||
        before.focus !== state.focus ||
        before.view !== state.view ||
        before.exploded !== state.exploded
      ) {
        frame();
      }
      sound.set(
        state.sound && !state.paused,
        state.rpm,
        state.throttlePct,
        state.misfire,
        shape.cylinders,
      );
    },
    labels(next) {
      names = next;
    },
    still(seconds) {
      frozen = true;
      for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30);
      render();
    },
    memory: () => ({ ...renderer.info.memory }),
    dispose() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      sound.dispose();
      disposeTree(body.root);
      disposeTree(machine.root);
      disposeTree(ground);
      for (const t of [glowTex, ringTex, scene.background, scene.environment])
        if (t instanceof THREE.Texture) t.dispose();
      renderer.dispose();
      overlay.remove();
      canvas.remove();
    },
  };
}

const alphas = new WeakMap<THREE.ShaderMaterial, number>();
function baseAlpha(m: THREE.ShaderMaterial): number {
  const known = alphas.get(m);
  if (known !== undefined) return known;
  const value = (m.uniforms.uAlpha as { value: number }).value;
  alphas.set(m, value);
  return value;
}

const LEVEL_COLOR = [new THREE.Color(), new THREE.Color(C.attention), new THREE.Color(C.fault)];
const originals = new WeakMap<THREE.MeshStandardMaterial, THREE.Color>();
function tintFault(m: THREE.MeshStandardMaterial, level: 0 | 1 | 2, beat: number): void {
  const original = originals.get(m);
  if (level) {
    if (!original) originals.set(m, m.emissive.clone());
    m.emissive.copy(LEVEL_COLOR[level] as THREE.Color).multiplyScalar(0.4 + beat * 0.45);
  } else if (original) {
    m.emissive.copy(original);
    originals.delete(m);
  }
}

function backdrop(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = g.createRadialGradient(256, 215, 0, 256, 215, 400);
  r.addColorStop(0, '#2a3290');
  r.addColorStop(0.42, '#1a1f5e');
  r.addColorStop(1, '#0e1235');
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Chão: anéis finos e uma sombra de luz, para o carro não flutuar. */
function floor(): THREE.Object3D {
  const g = new THREE.Group();
  const mat = (opacity: number, map: THREE.Texture | null = null) =>
    new THREE.MeshBasicMaterial({
      color: 0x5b6cff,
      map,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 4.6), mat(0.34, haloTexture(false)));
  g.add(pool);
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 2.7),
    new THREE.MeshBasicMaterial({
      color: 0x060820,
      map: haloTexture(false),
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );
  shade.position.z = 0.001;
  shade.renderOrder = 1;
  shade.name = 'shade';
  g.add(shade);
  for (const [r, o] of [
    [2.55, 0.4],
    [2.9, 0.18],
    [3.3, 0.08],
  ] as const) {
    g.add(new THREE.Mesh(new THREE.RingGeometry(r, r + 0.012, 128), mat(o)));
  }
  g.rotation.x = -Math.PI / 2;
  g.position.y = -0.002;
  return g;
}
