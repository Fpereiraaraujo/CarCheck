import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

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

type Anchor = 'plug' | 'chip' | 'radio' | 'led';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** Silhueta do conector OBD2 (SAE J1962): trapézio de cantos arredondados. */
function outline<T extends THREE.Path>(path: T, top: number, base: number, h: number, r: number) {
  const corners = [
    [-top / 2, h / 2],
    [top / 2, h / 2],
    [base / 2, -h / 2],
    [-base / 2, -h / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  corners.forEach((c, i) => {
    const toward = (n: number) => {
      const other = corners[(i + n) % 4] ?? c;
      return other.clone().sub(c).setLength(r).add(c);
    };
    const from = toward(3);
    const to = toward(1);
    if (i) path.lineTo(from.x, from.y);
    else path.moveTo(from.x, from.y);
    path.quadraticCurveTo(c.x, c.y, to.x, to.y);
  });
  path.closePath();
  return path;
}

function extrude(shape: THREE.Shape, depth: number, bevel: number) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 10,
    curveSegments: 32,
  });
}

const solid = (top: number, base: number, h: number, r: number) =>
  outline(new THREE.Shape(), top, base, h, r);

/** Casca oca, para a placa aparecer quando o scanner abre. */
function tube(top: number, base: number, h: number, r: number) {
  const shape = solid(top, base, h, r);
  shape.holes.push(outline(new THREE.Path(), top - 0.2, base - 0.2, h - 0.2, r * 0.7));
  return shape;
}

/** Logo na frente do aparelho: o símbolo em cima, o nome embaixo. */
function brand() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const g = canvas.getContext('2d');
  const font = `62px ${getComputedStyle(document.body).getPropertyValue('--font-title') || 'sans-serif'}`;
  const draw = () => {
    if (!g) return;
    g.clearRect(0, 0, 1024, 512);
    g.fillStyle = g.strokeStyle = '#f3f4ff';
    g.font = font;
    g.textAlign = 'center';
    g.fillText('RAIOX MOTOR', 512, 404);
    g.save();
    // Mesmo desenho de Brand.tsx, com o centro em 256, 256.
    g.translate(512, 176);
    g.scale(0.68, 0.68);
    g.translate(-256, -256);
    g.lineWidth = 16;
    g.lineCap = g.lineJoin = 'round';
    g.fill(new Path2D('M100 96h84l72 106 72-106h84L314 240H198z'));
    g.stroke(new Path2D('M198 272 100 416h84l72-106 72 106h84L314 272'));
    g.strokeStyle = '#ff5a66';
    g.stroke(new Path2D('M76 256h360'));
    g.restore();
    texture.needsUpdate = true;
  };
  draw();
  void document.fonts.load(font, 'RAIOX MOTOR').then(draw, () => undefined);
  return texture;
}

function build() {
  const navy = new THREE.MeshPhysicalMaterial({
    color: 0x10154f,
    roughness: 0.38,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
    side: THREE.DoubleSide,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0e2c, roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8c37a, metalness: 1, roughness: 0.25 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cdea, metalness: 1, roughness: 0.3 });
  const board = new THREE.MeshStandardMaterial({ color: 0x1f6f63, roughness: 0.5 });
  const coral = new THREE.MeshBasicMaterial({ color: 0xff4e63, toneMapped: false });
  const mint = new THREE.MeshBasicMaterial({ color: 0x4be3a4, toneMapped: false });

  const root = new THREE.Group();
  const add = (
    to: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    at: number[],
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0);
    to.add(mesh);
    return mesh;
  };

  // O encaixe e a placa são uma peça só; a casca, a linha coral e a tampa saem pela frente.
  const core = new THREE.Group();
  add(core, extrude(solid(2.05, 1.72, 0.78, 0.14), 0.75, 0.03), dark, [0, 0, -0.85]);
  const pin = new THREE.BoxGeometry(0.07, 0.2, 0.03);
  for (let i = 0; i < 8; i++)
    for (const y of [0.17, -0.17]) add(core, pin, gold, [-0.72 + i * 0.206, y, -0.9]);
  add(core, new THREE.BoxGeometry(1.75, 0.06, 1.5), board, [0, -0.12, 0.72]);
  const chip = add(core, new THREE.BoxGeometry(0.62, 0.12, 0.62), dark, [-0.38, -0.03, 0.5]);
  const leg = new THREE.BoxGeometry(0.05, 0.03, 0.08);
  for (let i = 0; i < 6; i++)
    for (const z of [0.15, 0.85]) add(core, leg, gold, [-0.63 + i * 0.1, -0.08, z]);
  const radio = add(core, new THREE.BoxGeometry(0.5, 0.1, 0.5), steel, [0.5, -0.04, 0.72]);
  // Antena em zigue-zague, desenhada na placa.
  for (let i = 0; i < 6; i++) {
    add(core, new THREE.BoxGeometry(0.03, 0.02, 0.26), gold, [0.3 + i * 0.08, -0.08, 1.2]);
    if (i < 5)
      add(core, new THREE.BoxGeometry(0.11, 0.02, 0.03), gold, [
        0.34 + i * 0.08,
        -0.08,
        i % 2 ? 1.08 : 1.32,
      ]);
  }
  const bit = new THREE.BoxGeometry(0.12, 0.07, 0.07);
  for (const [x, z] of [
    [-0.7, 1.2],
    [-0.5, 1.2],
    [-0.3, 1.2],
    [-0.1, 1.2],
    [0.5, 0.3],
    [0.72, 0.3],
  ])
    add(core, bit, steel, [x ?? 0, -0.06, z ?? 0]);

  const shell = add(root, extrude(tube(2.5, 2.2, 1.25, 0.22), 1.24, 0.12), navy, []);
  const band = add(root, extrude(tube(2.54, 2.24, 1.29, 0.22), 0.03, 0.115), coral, []);
  const cap = new THREE.Group();
  add(cap, extrude(solid(2.5, 2.2, 1.25, 0.22), 0.26, 0.12), navy, []);
  const label = new THREE.MeshBasicMaterial({ map: brand(), transparent: true, toneMapped: false });
  add(cap, new THREE.PlaneGeometry(2, 1), label, [0, 0.06, 0.392]);
  const led = add(cap, new THREE.CircleGeometry(0.04, 24), mint, [0, -0.46, 0.393]);
  root.add(core, cap);

  const anchors: Record<Anchor, THREE.Object3D> = { plug: new THREE.Object3D(), chip, radio, led };
  anchors.plug.position.set(0, 0.4, -0.5);
  core.add(anchors.plug);

  /** 0 = fechado, 1 = aberto. O centro fica parado. */
  const open = (k: number) => {
    core.position.z = -0.5 - 1.75 * k;
    shell.position.z = -0.5 + 0.55 * k;
    band.position.z = 0.8 + 1.15 * k;
    cap.position.z = 0.98 + 1.6 * k;
  };
  return { root, anchors, open, mint };
}

export function createScanner(host: HTMLElement, { labels = {}, onDock }: Options = {}): Scanner {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  host.append(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
  for (const [color, power, x, y, z] of [
    [0xe6eaff, 2, -1, 2, 5],
    [0xff5a66, 4, -5, 2, -1],
    [0x5b6cff, 2, 5, 0, -1],
  ] as const) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const { root, anchors, open, mint } = build();
  scene.add(root);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);

  const tags = Object.entries(labels).map(([id, text]) => {
    const el = document.createElement('span');
    el.className = `scanner-tag ${id === 'chip' || id === 'led' ? 'below' : ''}`;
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
      lerp(lerp(width > 700 ? 0.86 : 1, width > 700 ? 0.58 : 0.68, inside), 0.17, dive) *
        lerp(0.15, 1, arrive),
    );
    mint.color.setHex(still || Math.sin(seconds * 4) > -0.4 ? 0x4be3a4 : 0x176048);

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
    const dt = Math.min(0.05, (now - last) / 1000);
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
