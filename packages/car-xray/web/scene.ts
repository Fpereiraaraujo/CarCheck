import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { shownTurnsPerSecond } from '../src/cycle';
import type { PartId } from '../src/parts';
import { EMPTY_XRAY_STATE, type XrayEvent, type XrayState } from '../src/state';
import { buildBody } from './body';
import { buildMachine, type Part } from './machine';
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

const CAR: Shot = { target: v(0.12, 0.6, 0), yaw: 0.62, pitch: 0.34, size: 2.0, wide: 1.36 };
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
};
const PART_SIZE: Partial<Record<PartId, number>> = {
  engine: 0.42,
  camshaft: 0.36,
  gearbox: 0.42,
  radiator: 0.62,
  fuelTank: 0.8,
  muffler: 0.55,
  wheels: 1.7,
  intake: 0.42,
  exhaust: 0.4,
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
const IN_FRONT: ReadonlySet<PartId> = new Set(['radiator', 'intake', 'airbag', 'wheels']);
const CAR_LABELS: readonly PartId[] = ['engine', 'battery', 'fuelTank', 'catalyst'];

export interface Xray {
  set(patch: Partial<XrayState>): void;
  labels(names: Partial<Record<PartId, string>>): void;
  /** Congela o tempo e desenha um quadro (prints e testes). */
  still(seconds: number): void;
  parts: ReadonlyMap<PartId, Part>;
}

export function createXray(host: HTMLElement, emit: (e: XrayEvent) => void): Xray {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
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

  const body = buildBody();
  const machine = buildMachine();
  scene.add(body.root, body.wheels, machine.root, floor());
  // As rodas também são uma peça (sensor de velocidade).
  body.wheels.userData.part = 'wheels';
  const wheelMaterials = new Set<THREE.Material>();
  body.wheels.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m) wheelMaterials.add(m);
  });
  machine.parts.set('wheels', {
    id: 'wheels',
    group: body.wheels,
    anchor: v(1.36, 0.315, 0.8),
    explode: v(0, 0, 0),
    materials: [...wheelMaterials].map((material) => ({
      material,
      opacity: 1,
      transparent: false,
    })),
    shown: 1,
  });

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

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const orbit = {
    target: CAR.target.clone(),
    yaw: CAR.yaw + 1.1,
    pitch: 0.42,
    size: 2.5,
    wide: 1.36,
  };
  const goal = { ...CAR, wide: CAR.wide ?? 1, target: CAR.target.clone() };
  let touched = 0;
  let state: XrayState = { ...EMPTY_XRAY_STATE };
  let names: Partial<Record<PartId, string>> = {};
  let crank = 0;
  let turns = 0;
  let explode = 0;
  let shell = 1;
  let time = 0;
  let frozen = false;
  let heat: number | null = null;
  const sound = new EngineSound();

  const partAt = (p: Part, out = new THREE.Vector3()) =>
    out.copy(p.anchor).addScaledVector(p.explode, explode);

  const frame = () => {
    const f = state.focus ? machine.parts.get(state.focus) : null;
    let shot = state.exploded ? EXPLODED : state.view === 'engine' ? ENGINE : CAR;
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

  const ray = new THREE.Raycaster();
  const pick = (e: PointerEvent): PartId | null => {
    const box = canvas.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    // Peças pequenas primeiro: o dedo acerta o centro mais perto, sem precisar de mira.
    if (shell < 0.6) {
      let best: { id: PartId; d: number } | null = null;
      for (const p of machine.parts.values()) {
        if (p.id === 'engine' || p.id === 'camshaft' || p.id === 'wheels') continue;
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
    for (const hit of ray.intersectObjects([machine.root, body.wheels], true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.part) o = o.parent;
      if (!o) continue;
      const id = o.userData.part as PartId;
      // Bloco e cabeçote são translúcidos: a peça de dentro ganha.
      if (id !== 'engine' && id !== 'camshaft') return id;
      ghost ??= id;
    }
    return ghost;
  };

  // ---- Nomes sobre as peças ----------------------------------------------------------------------
  const tags = new Map<PartId, HTMLElement>();
  const drawLabels = (w: number, h: number) => {
    const want: PartId[] = state.focus
      ? [state.focus]
      : [
          ...state.faults.slice(0, 1),
          ...(state.view === 'engine' || state.exploded ? ENGINE_LABELS : CAR_LABELS),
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
      el.className = state.faults.includes(id) ? 'fault' : '';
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
    const inEngine = state.view === 'engine' || state.exploded || state.focus !== null;
    turns += (shownTurnsPerSecond(state.rpm) - turns) * ease(3);
    if (turns < 0.004) turns = 0;
    crank += dt * turns * Math.PI * 2;
    explode += ((state.exploded ? 1 : 0) - explode) * ease(4.5);
    shell += ((inEngine ? 0.13 : 1) - shell) * ease(4);
    const wantHeat =
      state.coolantC === null ? null : THREE.MathUtils.clamp((state.coolantC - 55) / 60, 0, 1);
    heat =
      wantHeat === null ? null : (heat ?? wantHeat) + (wantHeat - (heat ?? wantHeat)) * ease(2);

    if (!reduced && !frozen && fingers.size === 0 && !state.focus && time - touched > 2.5) {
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
      misfire: state.misfire,
      explode,
      spotlight: spot ? Number(spot[1]) : null,
    });

    const beat = 0.5 + 0.5 * Math.sin(time * 4.2);
    for (const p of machine.parts.values()) {
      const lit = !state.focus || state.focus === p.id;
      // De perto, o que fica na frente dos pistões vira transparente.
      const veil = inEngine && !state.focus && !state.exploded && IN_FRONT.has(p.id);
      // O motor continua visível em volta do cilindro em destaque.
      const rest = spot && p.id === 'engine' ? 0.5 : 0.16;
      p.shown += ((lit ? (veil ? 0.3 : 1) : rest) - p.shown) * ease(5);
      if (p.id !== 'wheels') p.group.position.copy(p.explode).multiplyScalar(explode);
      const bad = state.faults.includes(p.id);
      for (const { material: m, opacity, transparent } of p.materials) {
        const faded = p.shown < 0.985;
        m.opacity = opacity * p.shown;
        if (m.transparent !== (transparent || faded)) {
          m.transparent = transparent || faded;
          m.needsUpdate = true;
        }
        m.depthWrite = !transparent && p.shown > 0.6;
        // Só peças inteiras acendem; no motor, o aro já mostra o lugar.
        if (m instanceof THREE.MeshStandardMaterial && p.id !== 'engine') tintFault(m, bad, beat);
      }
    }
    for (const m of body.shells)
      (m.uniforms.uAlpha as { value: number }).value = baseAlpha(m) * shell;
    for (const { material, opacity } of body.lines) material.opacity = opacity * shell ** 1.6;
    const linkAlpha = (1 - explode) * (state.focus ? 0.22 : 1);
    for (const m of machine.links) (m.uniforms.uAlpha as { value: number }).value = linkAlpha;

    // Faixa de varredura na entrada.
    const scan = reduced ? 99 : 2.7 - time * 2.1;
    for (const m of body.shells)
      (m.uniforms.uScan as { value: number }).value = scan > -3 ? scan : 99;

    marks.forEach(({ glow, ring }, i) => {
      const id = state.faults[i];
      const p = id ? machine.parts.get(id) : undefined;
      const on = p !== undefined && (!state.focus || state.focus === id);
      glow.visible = ring.visible = on;
      if (!p || !on) return;
      partAt(p, glow.position);
      ring.position.copy(glow.position);
      const s = 0.075 + beat * 0.02;
      glow.scale.setScalar(s * (state.focus ? 2.1 : 1.5));
      glow.material.opacity = state.focus ? 0.16 + beat * 0.12 : 0.4 + beat * 0.3;
      const wave = (time * 0.7) % 1;
      ring.scale.setScalar(0.03 + wave * (state.focus ? 0.17 : 0.1));
      ring.material.opacity = (1 - wave) * 0.9;
    });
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
  let ratio = renderer.getPixelRatio();
  let frames = 0;
  let since = performance.now();
  const adapt = (now: number) => {
    if (now - last > 200) {
      frames = 0;
      since = now;
      return;
    }
    if (++frames < 45) return;
    const mean = (now - since) / frames;
    frames = 0;
    since = now;
    if (mean > 26 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.35);
      renderer.setPixelRatio(ratio);
      resize();
    }
  };
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    if (!frozen && !state.paused && !document.hidden) {
      adapt(now);
      step(dt);
      render();
    }
    last = now;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sound.suspend();
    else if (state.sound) sound.resume();
  });
  canvas.addEventListener('webglcontextlost', () =>
    emit({ type: 'error', message: 'webglcontextlost' }),
  );

  return {
    parts: machine.parts,
    set(patch) {
      const before = state;
      state = { ...state, ...patch };
      if (
        before.focus !== state.focus ||
        before.view !== state.view ||
        before.exploded !== state.exploded
      ) {
        frame();
      }
      sound.set(state.sound && !state.paused, state.rpm, state.misfire);
    },
    labels(next) {
      names = next;
    },
    still(seconds) {
      frozen = true;
      for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30);
      render();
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

const faultColor = new THREE.Color(C.fault);
const originals = new WeakMap<THREE.MeshStandardMaterial, THREE.Color>();
function tintFault(m: THREE.MeshStandardMaterial, bad: boolean, beat: number): void {
  const original = originals.get(m);
  if (bad) {
    if (!original) originals.set(m, m.emissive.clone());
    m.emissive.copy(faultColor).multiplyScalar(0.45 + beat * 0.5);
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
