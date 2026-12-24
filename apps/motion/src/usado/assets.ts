import * as THREE from 'three';
import { loadAssets, type Assets } from '../components/assets';

/** Capturas do app em 24/12 (branch claude/raiox-telas), rodando com o carro simulado: compra de usado de ponta a ponta. */
const TELAS = ['diag', 'compra', 'laudo', 'preco', 'vistoria'] as const;

export async function loadUsado(url: (f: string) => string): Promise<Assets> {
  const base = await loadAssets(url);
  const L = new THREE.ImageBitmapLoader();
  L.setOptions({ imageOrientation: 'flipY' });
  const load = async (n: string) => {
    const t = new THREE.Texture(await L.loadAsync(url(`telas/usado/${n}.jpg`)));
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    return t;
  };
  await Promise.all(TELAS.map(async (n) => { base.tex[n] = await load(n); }));
  // Ao vivo com a rotação variando, no lugar da sequência em marcha lenta da campanha 02.
  base.live = await Promise.all(base.live.map((_, i) => load(`aovivo-${String(i).padStart(2, '0')}`)));
  return base;
}
