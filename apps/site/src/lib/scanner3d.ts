import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Scanner ilustrativo em 3D. Representa o produto: não é o projeto do aparelho vendido. */
export interface Scanner {
  /** 0 = inteiro, 1 = aberto, 2 = encaixado na tomada do carro. */
  progress(p: number): void;
  pause(paused: boolean): void;
  dispose(): void;
}

interface Options {
  /** Nomes que aparecem com o scanner aberto. */
  labels?: Partial<Record<Anchor, string>>;
  /** Avisa quando encaixa ou sai da tomada. */
  onDock?(docked: boolean): void;
}

type Anchor = 'plug' | 'chip' | 'radio';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** Medidas em centímetros, as mesmas do scanner do comercial. */
const BODY = { w: 5.2, h: 3.1, d: 2.6, r: 0.72 };
const NECK = BODY.h / 2 - 0.05;
const PLUG = NECK + 1;

/** Contorno de um retângulo de cantos redondos, recuado `inset` para dentro. */
function rounded(w: number, h: number, r: number, inset = 0) {
  const points: THREE.Vector2[] = [];
  const k = Math.max(0.02, r - inset);
  const [x, y] = [w / 2 - inset - k, h / 2 - inset - k];
  for (const [cx, cy, from] of [[x, y, 0], [-x, y, 1], [-x, -y, 2], [x, -y, 3]] as const) {
    for (let i = 0; i <= 16; i++) {
      const a = ((from + i / 16) * Math.PI) / 2;
      points.push(new THREE.Vector2(cx + k * Math.cos(a), cy + k * Math.sin(a)));
    }
  } // prettier-ignore
  return points;
}

/** Peça oca: o contorno percorre o perfil (recuo, altura) e fecha no meio do último ponto. */
function molded(w: number, h: number, r: number, profile: readonly (readonly [number, number])[]) {
  const at: number[] = [];
  const index: number[] = [];
  let n = 0;
  profile.forEach(([inset, z], row) => {
    const ring = rounded(w, h, r, inset);
    n = ring.length;
    for (const p of ring) at.push(p.x, p.y, z);
    if (!row) return;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(row - 1) * n + i, (row - 1) * n + ((i + 1) % n)];
      index.push(a, b, a + n, b, b + n, a + n);
    }
  });
  const end = (profile.length - 1) * n;
  at.push(0, 0, profile.at(-1)?.[1] ?? 0);
  for (let i = 0; i < n; i++) index.push(end + i, end + ((i + 1) % n), end + n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return toCreasedNormals(g, 0.6);
}

/** Quarto de círculo do canto, para o perfil. */
const corner = (inset: number, z: number, r: number, steps = 8) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((i / steps) * Math.PI) / 2;
    return [inset + r * (1 - Math.cos(a)), z - r * (1 - Math.sin(a))] as const;
  });

/** Silhueta do conector OBD2 (SAE J1962): trapézio de cantos arredondados. */
function trapezoid<T extends THREE.Path>(path: T, inset: number) {
  const [top, base, h, r] = [1.975 - inset, 1.725 - inset, 0.85 - inset, 0.24 - inset * 0.6];
  const corners = [[-top, h], [top, h], [base, -h], [-base, -h]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  ); // prettier-ignore
  corners.forEach((c, i) => {
    const toward = (n: number) => (corners[(i + n) % 4] ?? c).clone().sub(c).setLength(r).add(c);
    const from = toward(3);
    const to = toward(1);
    if (i) path.lineTo(from.x, from.y);
    else path.moveTo(from.x, from.y);
    path.quadraticCurveTo(c.x, c.y, to.x, to.y);
  });
  path.closePath();
  return path;
}

function extrude(shape: THREE.Shape, depth: number, bevel = 0) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 20,
  });
}
const plate = (w: number, h: number, r: number, depth: number, bevel = 0) =>
  extrude(new THREE.Shape(rounded(w, h, r)), depth, bevel);

/** Logo na frente do aparelho: o símbolo em cima, o nome embaixo. */
function brand() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const g = canvas.getContext('2d');
  const face = (size: number, name: string) =>
    `${size}px ${getComputedStyle(document.body).getPropertyValue(name) || 'sans-serif'}`;
  const draw = () => {
    if (!g) return;
    g.clearRect(0, 0, 1024, 512);
    g.fillStyle = g.strokeStyle = '#f3f4ff';
    g.textAlign = 'center';
    g.font = face(88, '--font-title');
    g.fillText('RAIOX MOTOR', 512, 366);
    g.font = `700 ${face(56, '--font-exo')}`;
    g.fillText('OBD2', 512, 446);
    g.save();
    // Mesmo desenho de Brand.tsx, com o centro em 256, 256.
    g.translate(512, 158);
    g.scale(0.66, 0.66);
    g.translate(-256, -256);
    g.lineWidth = 18;
    g.lineCap = g.lineJoin = 'round';
    g.fill(new Path2D('M100 96h84l72 106 72-106h84L314 240H198z'));
    g.stroke(new Path2D('M198 272 100 416h84l72-106 72 106h84L314 272'));
    g.strokeStyle = '#ff5a66';
    g.stroke(new Path2D('M76 256h360'));
    g.restore();
    texture.needsUpdate = true;
  };
  draw();
  void document.fonts.ready.then(draw);
  return texture;
}

/** Estúdio para os reflexos: luz macia por cima e duas faixas de cor, como na foto do produto. */
function studio() {
  const room = new THREE.Scene();
  for (const [color, power, w, h, x, y, z] of [
    [0xeef0ff, 16, 10, 4, -4, 8, 6],
    [0xc9d0ff, 14, 10, 1.6, 0, 9, -5],
    [0xffffff, 5, 2, 10, 8, 2, 9],
    [0xff5a66, 5, 1, 9, 12, 2, -6],
    [0x7f8dff, 14, 1.2, 10, -11, 2, -2],
    [0x2a3270, 1, 30, 30, 0, -9, 0],
  ] as const) {
    const lamp = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    lamp.material.color.set(color).multiplyScalar(power);
    lamp.position.set(x, y, z);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  }
  return room;
}

function build() {
  const shell = new THREE.MeshPhysicalMaterial({
    color: 0x1c2039,
    roughness: 0.42,
    clearcoat: 0.25,
    clearcoatRoughness: 0.4,
    side: THREE.DoubleSide,
  });
  const satin = new THREE.MeshPhysicalMaterial({
    color: 0x0d1024,
    roughness: 0.34,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x07080f, roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe3b75e, metalness: 1, roughness: 0.24 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cdea, metalness: 1, roughness: 0.3 });
  const board = new THREE.MeshStandardMaterial({ color: 0x182046, roughness: 0.42 });
  const coral = new THREE.MeshBasicMaterial({ color: 0xff5a66, toneMapped: false });
  const indigo = new THREE.MeshBasicMaterial({ color: 0x5b6cff, toneMapped: false });

  const add = (
    to: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    to.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  // Duas metades ocas: a da frente leva a logo.
  const { w, h, d, r } = BODY;
  const half = molded(w, h, r, [
    [0.2, 0.02],
    ...corner(0, d / 2, 0.3).map(([i, z], n) => (n ? [i, z] : [0, 0.02]) as [number, number]),
  ]);
  const lining = molded(w, h, r, [
    [0.2, 0.02],
    ...corner(0.2, d / 2 - 0.2, 0.2, 4).map(([i, z]) => [i, z] as [number, number]),
  ]);
  const front = new THREE.Group();
  const back = new THREE.Group();
  back.rotation.y = Math.PI;
  const rib = plate(0.09, 1.1, 0.04, 0.07, 0.02);
  for (const side of [front, back]) {
    add(side, half, shell);
    add(side, lining, dark);
    for (const x of [-1, 1])
      for (let i = 0; i < 3; i++)
        add(side, rib, satin, x * (w / 2 + 0.01), 0, 0.24 + i * 0.2).rotation.y = (x * Math.PI) / 2;
  }
  add(front, plate(w - 1, h - 1, 0.36, 0.02, 0.008), satin, 0, -0.02, d / 2 - 0.006);
  const label = new THREE.MeshBasicMaterial({ map: brand(), transparent: true, toneMapped: false });
  add(front, new THREE.PlaneGeometry(3.7, 1.85), label, 0, -0.02, d / 2 + 0.032);

  // O pescoço, o encaixe e a placa ficam no meio.
  const core = new THREE.Group();
  const neck = new THREE.Group();
  neck.rotation.x = -Math.PI / 2;
  neck.position.y = NECK;
  core.add(neck);
  add(neck, plate(4.55, 2.12, 0.42, 1.02, 0.14), shell);
  const cover = trapezoid(new THREE.Shape(), 0);
  cover.holes.push(trapezoid(new THREE.Path(), 0.17));
  add(neck, extrude(cover, 1.38, 0.04), satin, 0, 0, 1);
  add(neck, extrude(trapezoid(new THREE.Shape(), 0.1), 0.35), dark, 0, 0, 1);
  for (const x of [-1, 1]) add(neck, plate(1.28, 0.13, 0.03, 1), dark, x * 0.86, 0, 1.16);
  const pin = box(0.17, 0.065, 0.95);
  for (const y of [0.36, -0.36])
    for (let i = 0; i < 8; i++) add(neck, pin, gold, (i - 3.5) * 0.4, y, 1.66);
  const light = plate(1.12, 0.11, 0.054, 0.02);
  const cradle = plate(1.24, 0.2, 0.099, 0.02);
  for (const [x, color] of [
    [-1.18, coral],
    [1.18, indigo],
  ] as const) {
    add(core, cradle, satin, x, NECK + 0.42, 1.05);
    add(core, light, color, x, NECK + 0.42, 1.062);
  }

  const pcb = new THREE.Group();
  pcb.position.y = -0.02;
  core.add(pcb);
  add(pcb, plate(4.4, 2.4, 0.3, 0.1), board, 0, 0, -0.05);
  add(pcb, box(1.5, 0.9, 0.09), board, 0, 1.4, 0);
  const chip = add(pcb, plate(1.2, 1.2, 0.05, 0.14, 0.02), dark, -0.95, 0.05, 0.05);
  const leg = box(0.05, 0.12, 0.03);
  for (let i = 0; i < 10; i++)
    for (const y of [-1, 1]) add(pcb, leg, gold, -1.4 + i * 0.1, 0.05 + y * 0.66, 0.06);
  const radio = add(pcb, plate(1.15, 0.95, 0.06, 0.16, 0.03), steel, 1.05, -0.2, 0.05);
  // Antena em zigue-zague, desenhada na placa.
  for (let i = 0; i < 7; i++) {
    add(pcb, box(0.045, 0.34, 0.02), gold, 0.63 + i * 0.14, 0.72, 0.06);
    if (i < 6) add(pcb, box(0.18, 0.045, 0.02), gold, 0.7 + i * 0.14, i % 2 ? 0.57 : 0.87, 0.06);
  }
  const bit = box(0.2, 0.11, 0.1);
  for (const [x, y] of [
    [-1.9, 0.8], [-1.9, 0.55], [-1.9, 0.3], [-1.9, -0.5], [-1.9, -0.75], [-0.05, 0.6], [-0.05, 0.35],
    [-0.05, -0.55], [-0.05, -0.8], [0.45, -0.95], [0.75, -0.95], [1.05, -0.95],
  ] as const) add(pcb, bit, steel, x, y, 0.1); // prettier-ignore
  for (let i = 0; i < 5; i++) add(pcb, box(0.03, 0.5, 0.012), gold, -0.3 + i * 0.15, 1.15, 0.055);

  const model = new THREE.Group();
  model.add(core, front, back);
  // O centro do conjunto, contando o encaixe, fica na origem.
  model.position.y = -1.18;
  const root = new THREE.Group();
  const sized = new THREE.Group();
  sized.scale.setScalar(0.5);
  sized.add(model);
  root.add(sized);

  const plug = new THREE.Object3D();
  plug.position.y = PLUG + 1.38;
  core.add(plug);
  const anchors: Record<Anchor, THREE.Object3D> = { plug, chip, radio };

  /** 0 = fechado, 1 = aberto. O meio fica parado. */
  const open = (k: number) => {
    front.position.z = 3.1 * k;
    back.position.z = -2.5 * k;
  };
  return { root, anchors, open, coral };
}

export function createScanner(host: HTMLElement, { labels = {}, onDock }: Options = {}): Scanner {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  host.append(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = studio();
  scene.environment = pmrem.fromScene(room, 0.015).texture;
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) (o as THREE.Mesh).geometry.dispose();
  });
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xeef0ff, 2);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const { root, anchors, open, coral } = build();
  scene.add(root);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);

  const tags = Object.entries(labels).map(([id, text]) => {
    const el = document.createElement('span');
    el.className = `scanner-tag ${id === 'chip' ? 'below' : ''}`;
    el.textContent = text;
    host.append(el);
    return { el, at: anchors[id as Anchor] };
  });

  let width = 1;
  let height = 1;
  const resize = new ResizeObserver(() => {
    width = host.clientWidth || 1;
    height = host.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Em tela estreita a câmera recua, e o scanner cabe inteiro.
    camera.position.set(0, 0, 8.4 * Math.max(1, 1.12 / camera.aspect));
    camera.updateProjectionMatrix();
  });
  resize.observe(host);

  // Arrastar para os lados gira; para cima e para baixo a página continua rolando.
  let yaw = 0;
  let held: number | null = null;
  const down = (e: PointerEvent) => {
    held = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (held === null) return;
    yaw += (e.clientX - held) * 0.01;
    held = e.clientX;
  };
  const up = () => {
    held = null;
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  let target = 0;
  let p = 0;
  let entrance = still ? 1 : 0;
  let docked = false;
  let seconds = 0;
  const point = new THREE.Vector3();

  const step = (dt: number) => {
    seconds += dt;
    entrance = Math.min(1, entrance + dt / 1.7);
    p = still ? target : lerp(p, target, 1 - Math.exp(-dt * 4.5));
    if (held === null) yaw = lerp(yaw, Math.round(yaw / (Math.PI * 2)) * Math.PI * 2, dt * 0.8);

    const inside = smoothstep(p, 0.1, 0.95) * (1 - smoothstep(p, 1.05, 1.5));
    const dive = smoothstep(p, 1.3, 1.98);
    const arrive = 1 - (1 - entrance) ** 4;
    const sway = still ? 0 : (1 - dive) * Math.sin(seconds * 0.7);
    open(inside);
    root.rotation.set(
      lerp(lerp(0.3, 0.42, inside), 0.18, dive),
      lerp(lerp(-0.86, -1.02, inside), -0.3, dive) +
        sway * lerp(0.22, 0.05, inside) +
        yaw * (1 - dive) -
        (1 - arrive) * Math.PI * 2.5,
      0.05 * (1 - dive),
    );
    // No computador o texto fica à esquerda, então o scanner se afasta dele.
    root.position.x = width > 700 ? (1 - dive) * lerp(0.3, 0.42, inside) : 0;
    root.position.y = (1 - dive) * (still ? 0 : Math.sin(seconds * 1.1) * 0.05);
    root.scale.setScalar(
      lerp(lerp(width > 700 ? 0.86 : 1, width > 700 ? 0.56 : 0.62, inside), 0.17, dive) *
        lerp(0.15, 1, arrive),
    );
    coral.color.set(0xff5a66).multiplyScalar(still || Math.sin(seconds * 4) > -0.5 ? 1 : 0.35);

    // Encaixado, some aos poucos quando a história segue para o motor.
    canvas.style.opacity = String(1 - smoothstep(p, 2.15, 2.5));
    canvas.style.pointerEvents = p > 1.4 ? 'none' : 'auto';
    const now = p > 1.95;
    if (now !== docked) {
      docked = now;
      onDock?.(docked);
    }
    renderer.render(scene, camera);
    for (const { el, at } of tags) {
      at.getWorldPosition(point).project(camera);
      const half = el.offsetWidth / 2 + 6;
      const x = clamp(((point.x + 1) / 2) * width, half, width - half);
      el.style.opacity = String(smoothstep(inside, 0.85, 1));
      el.style.translate = `${x.toFixed(1)}px ${(((1 - point.y) / 2) * height).toFixed(1)}px`;
    }
  };

  let paused = false;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    // Em aparelho lento, o primeiro quadro pode vir com hora anterior à da montagem.
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (paused || document.hidden || (p > 2.55 && target > 2.55)) return;
    step(dt);
  });

  return {
    progress(next) {
      // Perto do aberto e do encaixe, completa o movimento sozinho.
      target = Math.abs(next - 1) < 0.25 ? 1 : next > 1.7 && next < 2.1 ? 2 : next;
    },
    pause(next) {
      paused = next;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mesh = o as THREE.Mesh<
          THREE.BufferGeometry,
          THREE.Material & { map?: THREE.Texture }
        >;
        mesh.geometry.dispose();
        mesh.material.map?.dispose();
        mesh.material.dispose();
      });
      scene.environment?.dispose();
      renderer.dispose();
      canvas.remove();
      tags.forEach((t) => t.el.remove());
    },
  };
}
