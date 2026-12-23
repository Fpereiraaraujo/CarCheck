import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FPS } from '../audio/timeline';
import { aim, type Shot } from './camera';
import { halton } from './choreography';
import type { Rig } from '../theme/lighting';

/** Uma cena do filme: `update` é função pura do tempo e devolve o enquadramento. */
export interface FilmScene {
  scene: THREE.Scene;
  rig?: Rig;
  update(t: number): Shot;
  /** Cena que aparece dentro da janela (círculo, letra) neste instante, com o próprio tempo. */
  portal?(t: number): FilmScene | null;
  /** Brilho das altas luzes, 0 a 1. */
  bloom?: number;
}

const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra }));

/**
 * Cada quadro é a média de N amostras. Em cada uma mudam o instante (desfoque de movimento),
 * o ponto da lente (profundidade de campo), a posição das luzes (sombra macia) e o subpixel (contornos lisos).
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly portal = { value: null as THREE.Texture | null };
  readonly size = { value: new THREE.Vector2() };
  /** Troca a lente de todas as cenas: serve para a capa, que pede mais margem. */
  fov = 0;
  private readonly cam = new THREE.PerspectiveCamera(28, 9 / 16, 0.05, 400);
  private readonly sub: THREE.WebGLRenderTarget;
  private readonly win: THREE.WebGLRenderTarget;
  private readonly acc: THREE.WebGLRenderTarget;
  private readonly b1: THREE.WebGLRenderTarget;
  private readonly b2: THREE.WebGLRenderTarget;
  private readonly add = quad('varying vec2 u; uniform sampler2D map; uniform float k; void main(){ gl_FragColor = vec4(min(texture2D(map, u).rgb, vec3(24.0)) * k, 1.0); }', { map: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private readonly bright = quad('varying vec2 u; uniform sampler2D map; void main(){ vec3 c = texture2D(map, u).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.0, 2.6, l), 1.0); }', { map: { value: null } });
  private readonly blur = quad('varying vec2 u; uniform sampler2D map; uniform vec2 d; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = -12; i <= 12; i++) { float g = exp(-float(i * i) / 50.0); s += texture2D(map, u + d * float(i)).rgb * g; w += g; } gl_FragColor = vec4(s / w, 1.0); }', { map: { value: null }, d: { value: new THREE.Vector2() } });
  private readonly grade = quad(/* glsl */ `
    varying vec2 u; uniform sampler2D map; uniform sampler2D glow; uniform float bloom; uniform float frame; uniform float grain;
    // Compressão só das altas luzes (Khronos Neutral sem o recorte dos escuros): o marinho e as telas do app saem na cor certa.
    vec3 tone(vec3 c) { float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24; float n = 1.0 - d * d / (p + d - 0.76); c *= n / p; float g = 1.0 - 1.0 / (0.15 * (p - n) + 1.0); return mix(c, vec3(n), g); }
    float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() {
      vec3 c = texture2D(map, u).rgb + texture2D(glow, u).rgb * bloom;
      vec2 v = (u - 0.5) * vec2(0.75, 1.0); c *= 1.0 - 0.35 * smoothstep(0.35, 0.85, length(v));
      c = tone(max(c, 0.0));
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      vec2 px = floor(gl_FragCoord.xy); float n = h(px + frame * 17.13) + h(px + frame * 9.71 + 71.0) - 1.0;
      gl_FragColor = vec4(c + n * grain, 1.0);
    }`, { map: { value: null }, glow: { value: null }, bloom: { value: 0.5 }, frame: { value: 0 }, grain: { value: 0.016 } });

  constructor(canvas: HTMLCanvasElement, readonly w: number, readonly h: number, public samples: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.autoClear = false;
    const rt = (a: number, b: number, type: THREE.TextureDataType, depthBuffer = false) => new THREE.WebGLRenderTarget(a, b, { type, depthBuffer, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.sub = rt(w, h, THREE.HalfFloatType, true);
    this.win = rt(w, h, THREE.HalfFloatType, true);
    this.acc = rt(w, h, THREE.FloatType);
    this.b1 = rt(w / 4, h / 4, THREE.HalfFloatType);
    this.b2 = rt(w / 4, h / 4, THREE.HalfFloatType);
    this.size.value.set(w, h);
    this.portal.value = this.win.texture;
  }

  private shoot(s: FilmScene, t: number, i: number, to: THREE.WebGLRenderTarget) {
    const shot = s.update(t);
    if (this.fov) shot.fov = this.fov;
    s.rig?.sample(i);
    // Disco da lente em espiral: poucas amostras já dão um desfoque redondo.
    const r = Math.sqrt((i + 0.5) / this.samples);
    const a = i * 2.39996;
    aim(this.cam, shot, this.w, this.h, [halton(i, 2) - 0.5, halton(i, 3) - 0.5], [Math.cos(a) * r, Math.sin(a) * r]);
    this.renderer.setRenderTarget(to);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(s.scene, this.cam);
  }

  /** Desenha o quadro `frame`. `shutter` 0.5 = obturador de 180°. */
  draw(pick: (t: number) => FilmScene, frame: number, shutter = 0.5) {
    const t = frame / FPS;
    const now = pick(t);
    const R = this.renderer;
    R.setRenderTarget(this.acc);
    R.setClearColor(0x000000, 1);
    R.clear();
    for (let i = 0; i < this.samples; i++) {
      // Ordem embaralhada, para o tempo não andar junto com a lente.
      const q = (i * 7 + 3) % this.samples;
      const ti = Math.max(0, t + (((q + 0.5) / this.samples - 0.5) * shutter) / FPS);
      const inner = now.portal?.(ti);
      if (inner) this.shoot(inner, ti, i, this.win);
      this.shoot(now, ti, i, this.sub);
      const m = this.add.material as THREE.ShaderMaterial;
      m.uniforms.map!.value = this.sub.texture;
      m.uniforms.k!.value = 1 / this.samples;
      R.setRenderTarget(this.acc);
      this.add.render(R);
    }
    const u = (q: FullScreenQuad) => (q.material as THREE.ShaderMaterial).uniforms;
    u(this.bright).map!.value = this.acc.texture;
    R.setRenderTarget(this.b1);
    this.bright.render(R);
    for (const s of [1, 2.6]) {
      u(this.blur).map!.value = this.b1.texture; u(this.blur).d!.value.set((s * 4) / this.w, 0); R.setRenderTarget(this.b2); this.blur.render(R);
      u(this.blur).map!.value = this.b2.texture; u(this.blur).d!.value.set(0, (s * 4) / this.h); R.setRenderTarget(this.b1); this.blur.render(R);
    }
    const g = u(this.grade);
    g.map!.value = this.acc.texture; g.glow!.value = this.b1.texture; g.bloom!.value = now.bloom ?? 0.35; g.frame!.value = frame;
    R.setRenderTarget(null);
    this.grade.render(R);
  }
}
