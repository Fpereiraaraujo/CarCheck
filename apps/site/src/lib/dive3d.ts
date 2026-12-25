import { DEFAULT_SHAPE, type PartId } from '@carcheck/car-xray';
import { BODIES } from '@carcheck/car-xray/web/bodies';
import { buildBody } from '@carcheck/car-xray/web/body';
import { disposeTree } from '@carcheck/car-xray/web/kit';
import { buildMachine, type MachineInput } from '@carcheck/car-xray/web/machine';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Radiografia do carro da abertura: o mesmo desenho do app, com material de raio-x, e a câmera que
 * entra no motor. As fotos de `scripts/fotos` usam a mesma câmera, por isso os dois lados da linha casam.
 */
export interface Dive {
  /** `dive` leva a câmera até o motor; `lit` (0 a 1) é até onde a linha já acendeu a falha. */
  set(view: { dive: number; lit: number }): void;
  pause(paused: boolean): void;
  dispose(): void;
}

interface Framing {
  /** Proporção da foto. A tela mostra um recorte dela, como `object-fit: cover`. */
  aspect: number;
  /** Largura da foto dividida pela distância: tangente do meio ângulo horizontal. */
  half: number;
  yaw: number;
  camera: THREE.Vector3;
  target: THREE.Vector3;
}
interface Shot extends Framing {
  /** Onde o motor fica na tela no fim do mergulho, de -1 a 1. */
  place: [number, number];
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const START: Record<'wide' | 'tall', Framing> = {
  wide: { aspect: 16 / 9, half: 12 / 38, yaw: 30, camera: v(0, 0.6, 10), target: v(0, 1.15, 0) },
  tall: {
    aspect: 9 / 16,
    half: 12 / 72,
    yaw: 34,
    camera: v(0.6, 0.8, 10),
    target: v(0.9, 1.3, 0),
  },
};
const END: Record<'wide' | 'tall', Shot> = {
  wide: {
    aspect: 16 / 9,
    half: 12 / 40,
    yaw: 62,
    camera: v(0, 1.15, 3.5),
    target: v(0, 0, 0),
    place: [0.4, -0.02],
  },
  tall: {
    aspect: 9 / 16,
    half: 12 / 74,
    yaw: 62,
    camera: v(0, 1.3, 4.5),
    target: v(0, 0, 0),
    place: [0, 0.36],
  },
};
/** Meio do motor, no carro. */
const ENGINE = v(1.42, 0.6, 0.1);
/** Câmara do cilindro 1, o do exemplo. */
const CHAMBER = v(1.46, 0.56, 0.3);
const FAULTY: ReadonlySet<PartId> = new Set(['cyl1']);
const DENSE: ReadonlySet<PartId> = new Set([
  'engine', 'head', 'oilPan', 'crankshaft', 'camshaft', 'pistons', 'rods', 'valves', 'gearbox',
  'cyl1', 'cyl2', 'cyl3', 'cyl4', 'battery', 'alternator', 'starter', 'clutch', 'differential',
]); // prettier-ignore

/** Quase transparente de frente e claro no contorno; as camadas somam, como em um filme de raio-x. */
function film(
  color: string,
  face: number,
  edge: number,
  power: number,
  block: number,
  shared: Record<string, THREE.IUniform>,
  defines: Record<string, string> = {},
) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uFilm: { value: new THREE.Vector4(face, edge, power, block) },
      uFade: { value: 1 },
      ...shared,
    },
    defines,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        vN = transformedNormal;
        vP = mvPosition.xyz;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec4 uFilm;
      uniform float uFade;
      uniform float uLit;
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), uFilm.z);
        vec3 light = uColor * mix(uFilm.x * uFade, uFilm.y, rim);
        #ifdef FAULTY
          // A linha passou: a peça com defeito acende.
          float lit = step(gl_FragCoord.x, uLit);
          #ifdef HIDDEN
            light *= lit;
          #endif
          light = mix(light, vec3(1.0, 0.42, 0.03) * (0.8 + 2.2 * rim), lit);
        #endif
        gl_FragColor = vec4(light * uFade, uFilm.w * uFade);
      }`,
  });
}

const REST: MachineInput = {
  dt: 0,
  crank: 0,
  turnsPerSecond: 1,
  heat: null,
  charge: null,
  fuel: null,
  throttle: null,
  misfire: [1],
  explode: 0,
  spotlight: null,
};

/**
 * Menos desenhos por quadro: junta, por material, tudo o que está parado e, em cada eixo que gira,
 * as peças presas nele.
 */
function joinRigid(root: THREE.Group, turnTo: (crank: number) => void) {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh)
      meshes.push(o as THREE.Mesh);
  });
  /** Objetos que mudam de lugar em relação ao pai. */
  const moving = new Set<THREE.Object3D>();
  const first = new Map<THREE.Object3D, THREE.Matrix4>();
  for (const crank of [0, 1.1, 2.9, 5.3, 8.2]) {
    turnTo(crank);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const was = first.get(o);
      if (!was) first.set(o, o.matrix.clone());
      else if (!was.equals(o.matrix)) moving.add(o);
    });
  }
  const groups = new Map<string, { host: THREE.Object3D; meshes: THREE.Mesh[] }>();
  for (const m of meshes) {
    if (moving.has(m)) continue;
    let host: THREE.Object3D = m;
    while (host !== root && !moving.has(host)) host = host.parent ?? root;
    const key = `${host.id}/${(m.material as THREE.Material).id}`;
    const group = groups.get(key) ?? { host, meshes: [] };
    group.meshes.push(m);
    groups.set(key, group);
  }
  for (const { host, meshes: group } of groups.values()) {
    const [one] = group;
    if (!one || group.length < 2) continue;
    const toHost = host.matrixWorld.clone().invert();
    const joined = mergeGeometries(
      group.map((m) => {
        const whole = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const name of Object.keys(whole.attributes))
          if (name !== 'position' && name !== 'normal') whole.deleteAttribute(name);
        return whole.applyMatrix4(toHost.clone().multiply(m.matrixWorld));
      }),
    );
    host.add(new THREE.Mesh(joined, one.material));
    for (const m of group) {
      m.removeFromParent();
      m.geometry.dispose();
    }
  }
}

/** Deixa o navegador atender toque e rolagem entre uma etapa pesada e outra. */
const breathe = () => new Promise((done) => setTimeout(done));

async function buildCar(shared: Record<string, THREE.IUniform>) {
  const ice = '#a9beff';
  const shell = film('#7a94ff', 0.006, 0.72, 3.3, 0, shared);
  const glass = film('#8fb4ff', 0.004, 0.4, 3.4, 0, shared);
  const seat = film('#6e8bff', 0.012, 0.22, 2.4, 0, shared);
  const tyre = film('#5c74e6', 0.02, 0.3, 2, 0.02, shared);
  const wheel = film(ice, 0.05, 0.5, 1.5, 0.03, shared);
  const engine = film('#d5dfff', 0.03, 0.5, 1.7, 0.05, shared);
  const other = film(ice, 0.035, 0.44, 1.6, 0.05, shared);
  const line = film('#8fa6ff', 0.08, 0.5, 1.4, 0, shared);
  const faulty = film('#d5dfff', 0.035, 0.42, 1.6, 0.05, shared, { FAULTY: '' });
  const chamber = film('#000000', 0, 0, 1, 0, shared, { FAULTY: '', HIDDEN: '' });

  const root = new THREE.Group();
  const body = buildBody(BODIES.sedan);
  await breathe();
  const machine = buildMachine(DEFAULT_SHAPE, BODIES.sedan);
  await breathe();
  const [paint, window] = body.shells;
  const drop: THREE.Object3D[] = [];
  body.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const was = mesh.material as THREE.Material;
    if (!body.shells.includes(was as THREE.ShaderMaterial)) drop.push(mesh);
    mesh.material = was === paint ? shell : was === window ? glass : seat;
  });
  for (const { id, group } of machine.parts.values()) {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const was = mesh.material as THREE.MeshStandardMaterial;
      if (was.type === 'MeshBasicMaterial') drop.push(mesh);
      else if (was.type === 'ShaderMaterial') mesh.material = line;
      else if (id === 'wheels') mesh.material = was.color.getHex() === 0x2a2f63 ? tyre : wheel;
      else mesh.material = FAULTY.has(id) ? faulty : DENSE.has(id) ? engine : other;
    });
  }
  for (const o of drop) o.removeFromParent();
  const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.13, 40), chamber);
  cylinder.position.copy(CHAMBER);
  root.add(cylinder);
  root.add(body.root, machine.root);
  joinRigid(root, (crank) => machine.update({ ...REST, crank }));
  return { root, machine, shell, glass, seat, tyre, wheel, line, engine, other };
}

/** Fundo do estúdio, reflexo no piso e revelação do filme (a soma satura devagar, sem estourar). */
function buildPrint() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uFilmed: { value: null },
      uFloor: { value: null },
      uFloorOn: { value: 1 },
      uTexel: { value: new THREE.Vector2() },
      uFrom: { value: v(0, 0, 0) },
      uHalo: { value: new THREE.Vector4() },
      uToWorld: { value: new THREE.Matrix4() },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform mat4 uToWorld;
      varying vec2 vUv;
      varying vec3 vFar;
      void main() {
        vUv = uv;
        vec4 far = uToWorld * vec4(position.xy, 1.0, 1.0);
        vFar = far.xyz / far.w;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uFilmed;
      uniform sampler2D uFloor;
      uniform float uFloorOn;
      uniform vec2 uTexel;
      uniform vec3 uFrom;
      uniform vec4 uHalo;
      varying vec2 vUv;
      varying vec3 vFar;
      const vec3 EDGE = vec3(0.0027, 0.0036, 0.0181);
      const vec3 GLOW = vec3(0.0145, 0.0195, 0.0900);
      // Luz atrás do carro, em uma parede a 8 m.
      vec3 wall(vec3 from, vec3 ray) {
        vec3 hit = from + ray * ((-8.0 - from.z) / min(-0.001, ray.z));
        float d = length(vec2(hit.x, (hit.y - 0.9) * 0.85)) / 4.1;
        return mix(EDGE, GLOW, smoothstep(0.0, 1.0, 1.0 - d));
      }
      void main() {
        vec3 ray = normalize(vFar - uFrom);
        vec3 light = wall(uFrom, ray);
        float down = -uFrom.y / min(-0.0001, ray.y);
        vec3 spot = uFrom + ray * down;
        float ground = step(ray.y, 0.0) * step(-8.0, spot.z);
        if (ground > 0.5) {
          float near = smoothstep(4.4, 0.6, length(spot.xz));
          light = mix(light, EDGE * 0.7 + wall(spot, reflect(ray, vec3(0, 1, 0))) * 0.35, near);
          if (uFloorOn > 0.0) {
            vec3 mirror = vec3(0.0);
            float sum = 0.0;
            for (int i = -4; i <= 4; i++) for (int j = -2; j <= 2; j++) {
              vec2 at = vec2(float(j), float(i));
              float w = exp(-dot(at, at) * 0.12);
              mirror += texture2D(uFloor, vUv + at * uTexel * vec2(1.6, 2.4)).rgb * w;
              sum += w;
            }
            light += mirror / sum * 0.34 * near * uFloorOn;
          }
        }
        vec4 filmed = texture2D(uFilmed, vUv);
        light = light * (1.0 - filmed.a) + filmed.rgb;
        vec2 off = (gl_FragCoord.xy - uHalo.xy) / uHalo.z;
        light += vec3(1.0, 0.42, 0.05) * exp(-dot(off, off) * 5.0) * uHalo.w;
        light = 1.0 - exp(-light * 1.12);
        gl_FragColor = linearToOutputTexel(vec4(light, 1.0));
        // Grão mínimo: sem ele o degradê escuro aparece em faixas.
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor.rgb += (grain - 0.5) / 170.0;
      }`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  return { scene, material };
}

const { lerp, smoothstep, degToRad } = THREE.MathUtils;

export async function createDive(
  host: HTMLElement,
  {
    still = false,
    onFrame,
    onLost,
  }: {
    still?: boolean;
    onFrame?(fault: { x: number; y: number }): void;
    /** O navegador tomou a placa de vídeo de volta: hora de mostrar as fotos. */
    onLost?(): void;
  },
): Promise<Dive> {
  const renderer = new THREE.WebGLRenderer({ alpha: false, powerPreference: 'high-performance' });
  // Sem cor em meia precisão, a soma das camadas estoura: ficam as fotos.
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    renderer.dispose();
    throw new Error('sem EXT_color_buffer_float');
  }
  const canvas = renderer.domElement;
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    onLost?.();
  });
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';

  const options = { type: THREE.HalfFloatType, depthBuffer: false };
  const samples = devicePixelRatio >= 1.5 ? 2 : 4;
  const filmed = new THREE.WebGLRenderTarget(1, 1, { ...options, samples });
  const floor = new THREE.WebGLRenderTarget(1, 1, options);
  const shared = { uLit: { value: 0 } };
  const car = await buildCar(shared);
  await breathe();
  const scene = new THREE.Scene();
  const turn = new THREE.Group();
  turn.add(car.root);
  scene.add(turn);
  const print = buildPrint();
  const look = print.material.uniforms as Record<string, THREE.IUniform>;
  look.uFilmed = { value: filmed.texture };
  look.uFloor = { value: floor.texture };
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1);

  let width = 1;
  let height = 1;
  // Acima disso a diferença não aparece neste desenho e o custo por quadro quase dobra.
  let ratio = Math.min(devicePixelRatio, 1.5);
  const size = () => {
    width = host.clientWidth || 1;
    height = host.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    filmed.setSize(Math.round(width * ratio), Math.round(height * ratio));
    floor.setSize(Math.round(width / 3), Math.round(height / 3));
    (look.uTexel?.value as THREE.Vector2).set(3 / width, 3 / height);
  };

  let dive = 0;
  let lit = 0;
  let crank = 0.6;
  const engine = v(0, 0, 0);
  const from = v(0, 0, 0);
  const to = v(0, 0, 0);
  const point = v(0, 0, 0);

  const aim = () => {
    const kind = width < height ? 'tall' : 'wide';
    const a = START[kind];
    const b = END[kind];
    const e = smoothstep(dive, 0, 1);
    turn.rotation.y = -degToRad(lerp(a.yaw, b.yaw, e));
    engine.copy(ENGINE).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn.rotation.y);
    // O olhar chega ao motor antes da câmera.
    to.copy(a.target).lerp(engine, Math.min(1, e * 1.2));
    from.copy(a.camera).sub(a.target).lerp(b.camera, e).add(to);
    camera.position.copy(from);
    camera.lookAt(to);
    // Recorte igual ao `object-fit: cover` das fotos.
    const fullW = Math.max(width, height * a.aspect);
    const fullH = fullW / a.aspect;
    const half = lerp(a.half, b.half, e);
    camera.aspect = a.aspect;
    camera.fov = (Math.atan(half / a.aspect) * 360) / Math.PI;
    camera.setViewOffset(
      fullW,
      fullH,
      (fullW - width) / 2 - (b.place[0] * e * width) / 2,
      (fullH - height) / 2 + (b.place[1] * e * height) / 2,
      width,
      height,
    );
    camera.updateMatrixWorld();
    // Dentro do motor, lataria e rodas ficam só como sombra.
    const away = smoothstep(e, 0.35, 0.95);
    for (const [m, end] of [
      [car.shell, 0.13],
      [car.glass, 0.2],
      [car.seat, 0],
      [car.tyre, 0.12],
      [car.wheel, 0.12],
      [car.line, 0.4],
      [car.other, 0.2],
      [car.engine, 0.62],
    ] as const) {
      (m.uniforms.uFade as THREE.IUniform).value = lerp(1, end, away);
    }
    return e;
  };

  const draw = () => {
    const e = aim();
    car.machine.update({ ...REST, crank });
    const mirror = 1 - smoothstep(e, 0.25, 0.6);
    (look.uFloorOn as THREE.IUniform).value = mirror;
    shared.uLit.value = 0;
    if (mirror > 0) {
      turn.scale.y = -1;
      renderer.setRenderTarget(floor);
      renderer.clear();
      renderer.render(scene, camera);
      turn.scale.y = 1;
    }
    shared.uLit.value = lit * width * ratio;
    renderer.setRenderTarget(filmed);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    (look.uFrom?.value as THREE.Vector3).copy(camera.position);
    (look.uToWorld?.value as THREE.Matrix4).multiplyMatrices(
      camera.matrixWorld,
      camera.projectionMatrixInverse,
    );
    point.copy(CHAMBER).applyMatrix4(turn.matrixWorld).project(camera);
    const [px, py] = [((point.x + 1) / 2) * width, ((point.y + 1) / 2) * height];
    const glow = 0.3 * smoothstep(lit * width, px - 4, px + 60);
    (look.uHalo?.value as THREE.Vector4).set(
      px * ratio,
      py * ratio,
      Math.max(width, height) * 0.16 * ratio,
      glow,
    );
    renderer.render(print.scene, flat);
    // Topo da bobina, para a etiqueta.
    point.set(1.46, 0.84, CHAMBER.z).applyMatrix4(turn.matrixWorld).project(camera);
    onFrame?.({ x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height });
  };
  renderer.setClearColor(0x000000, 0);

  let frame = 0;
  let last = 0;
  let slow = 0;
  let dirty = true;
  let paused = false;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const gap = now - last;
    // Parado, 30 quadros por segundo bastam para o motor girar.
    if (!dirty && gap < 31) return;
    if (!dirty && still) return;
    last = now;
    // Aparelho lento: menos resolução em vez de engasgar.
    slow = gap > 42 && gap < 400 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 14 && ratio > 0.8) {
      ratio = Math.max(0.75, ratio * 0.72);
      slow = 0;
      size();
    }
    if (!still) crank += Math.min(gap, 60) * 0.0032;
    dirty = false;
    draw();
  };
  const resize = new ResizeObserver(() => {
    if (host.clientWidth === width && host.clientHeight === height) return;
    size();
    draw();
  });
  const dispose = () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    disposeTree(car.root);
    print.material.dispose();
    filmed.dispose();
    floor.dispose();
    renderer.dispose();
    canvas.remove();
  };

  size();
  // A placa de vídeo prepara os materiais em paralelo; desenhar antes disso trava a página.
  renderer.setRenderTarget(filmed);
  const film = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await Promise.all([film, renderer.compileAsync(print.scene, flat)]);
  if (lost) {
    dispose();
    throw new Error('contexto WebGL perdido');
  }
  host.append(canvas);
  draw();
  resize.observe(host);
  frame = requestAnimationFrame(loop);

  return {
    set(view) {
      if (view.dive === dive && view.lit === lit) return;
      ({ dive, lit } = view);
      dirty = true;
    },
    pause(next) {
      if (next === paused) return;
      paused = next;
      cancelAnimationFrame(frame);
      last = performance.now();
      if (!paused) frame = requestAnimationFrame(loop);
    },
    dispose,
  };
}
