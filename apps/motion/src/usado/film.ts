import type { FilmOptions, Film } from '../compositions/film';
import { Stage, type FilmScene } from '../motion/stage';
import { loadFaces } from '../motion/typography';
import type { Ctx } from '../scenes/context';
import { buildEnvs } from '../theme/lighting';
import { portalMaterial } from '../theme/materials';
import * as THREE from 'three';
import { loadUsado } from './assets';
import { SCENES } from './scenes';
import { FRAMES, sceneAt, type SceneId } from './tempo';

/** Campanha 03 num canvas. Mesmo palco da 02, com cenas, telas e tempos próprios. */
export async function createFilm(canvas: HTMLCanvasElement, o: FilmOptions): Promise<Film> {
  const [assets] = await Promise.all([loadUsado(o.url), loadFaces(o.url)]);
  const stage = new Stage(canvas, o.width, o.height, o.samples);
  stage.fov = o.fov ?? 0;
  const ctx: Ctx = { stage, assets, envs: buildEnvs(stage.renderer), portal: () => portalMaterial(stage.portal, stage.size) };
  const built = new Map<SceneId, FilmScene>();
  const get = (id: SceneId): FilmScene => {
    const known = built.get(id);
    if (known) return known;
    const s = SCENES[id](ctx, get);
    built.set(id, s);
    return s;
  };
  return {
    frames: FRAMES,
    draw: (frame: number) => stage.draw((t) => get(sceneAt(t)), frame, o.shutter),
    gpu: () => { const g = stage.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); },
    three: THREE.REVISION,
  };
}
