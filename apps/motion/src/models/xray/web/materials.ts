import * as THREE from 'three';

/** Paleta do estilo aprovado em 21/12 (marinho + coral). */
export const C = {
  bg0: 0x232a7a,
  bg1: 0x0e1235,
  shell: 0x8fa2ff,
  line: 0xb9c4ff,
  metal: 0xc3caf2,
  dark: 0x4a529c,
  cold: 0x3fc3ff,
  neutral: 0x9aa1da,
  hot: 0xff4e63,
  ember: 0xff9a6b,
  fuel: 0xffc266,
  ok: 0x3ee0a8,
  /** Região a investigar (código registrado). */
  attention: 0xffb52e,
  /** Aviso crítico confirmado. */
  fault: 0xff4e63,
  /** Peça escolhida. */
  select: 0x62d6ff,
} as const;

const VERT = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vec4 mv = viewMatrix * w;
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;

/** Lataria de raio-X: some de frente e brilha na borda. Abre as caixas de roda no shader. */
export function shellMaterial(
  color: number,
  strength: number,
  wheels: THREE.Vector2[] = [],
  arch = 0.365,
) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAlpha; uniform float uScan; uniform vec2 uWheels[2];
      uniform float uArch; uniform vec3 uPort; uniform float uR;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main() {
        if (uArch > 0.0 && abs(vW.z) > 0.5)
          for (int i = 0; i < 2; i++) if (distance(vW.xy, uWheels[i]) < uArch) discard;
        float dR = uR - distance(vW, uPort); if (dR < 0.0) discard;
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.4);
        float scan = smoothstep(0.22, 0.0, dR) * step(uR, 6.0) * 2.2;
        vec3 c = uColor * (0.045 + rim * 0.95) + vec3(1.0, 0.45, 0.42) * scan * (0.25 + rim);
        gl_FragColor = vec4(c * uAlpha, 1.0);
      }`,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uAlpha: { value: strength },
      uScan: { value: 99 }, uPort: { value: new THREE.Vector3(0.66, 0.5, -0.42) }, uR: { value: 99 },
      uArch: { value: wheels.length ? arch : 0 },
      uWheels: { value: wheels.length ? wheels : [new THREE.Vector2(), new THREE.Vector2()] },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** Tubo translúcido com pulsos correndo por dentro (água, ar, combustível, gases). */
export function flowMaterial(color: number, repeat: number) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAlpha; uniform float uPhase; uniform float uRepeat;
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main() {
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float d = fract(vUv.x * uRepeat - uPhase);
        float pulse = smoothstep(0.0, 0.35, d) * smoothstep(1.0, 0.55, d);
        float a = (0.16 + 0.55 * pow(f, 1.6) + 0.6 * pulse) * uAlpha;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uAlpha: { value: 1 },
      uPhase: { value: 0 },
      uRepeat: { value: repeat },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function solid(color: number, metalness = 0.55, roughness = 0.38) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: new THREE.Color(color).multiplyScalar(0.06),
  });
}

/** Peça translúcida que deixa ver o que tem dentro (bloco, tanque, câmbio). */
export function glass(color: number, opacity: number) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.2,
    roughness: 0.25,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color).multiplyScalar(0.12),
  });
}

export function haloTexture(ring: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (ring) {
    r.addColorStop(0, 'rgba(255,255,255,0)');
    r.addColorStop(0.74, 'rgba(255,255,255,0)');
    r.addColorStop(0.84, 'rgba(255,255,255,1)');
    r.addColorStop(0.9, 'rgba(255,255,255,.5)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
