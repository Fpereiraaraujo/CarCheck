import * as THREE from 'three';

export interface Assets { tex: Record<string, THREE.Texture>; live: THREE.Texture[] }

const STILLS = ['inicio', 'falha', 'falha2', 'ia', 'raiox', 'aovivo'] as const;

/** Capturas reais do app rodando com o simulador (branch smuch4, 22/12). */
export async function loadAssets(url: (f: string) => string): Promise<Assets> {
  const L = new THREE.ImageBitmapLoader();
  L.setOptions({ imageOrientation: 'flipY' });
  const load = async (f: string) => {
    const t = new THREE.Texture(await L.loadAsync(url(f)));
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    return t;
  };
  const tex: Record<string, THREE.Texture> = {};
  await Promise.all([...STILLS.map(async (n) => { tex[n] = await load(`telas/${n}.jpg`); }), ...['serigrafia', 'simbolo'].map(async (n) => { tex[n] = await load(`marca/${n}.png`); })]);
  const live = await Promise.all(Array.from({ length: 40 }, (_, i) => load(`telas/aovivo-${String(i).padStart(2, '0')}.jpg`)));
  return { tex, live };
}
