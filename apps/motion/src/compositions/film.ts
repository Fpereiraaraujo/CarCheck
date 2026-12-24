import * as THREE from 'three';
import { FRAMES, sceneAt, type SceneId } from '../audio/timeline';
import { loadAssets } from '../components/assets';
import { Stage, type FilmScene } from '../motion/stage';
import { loadFaces } from '../motion/typography';
import { buildEnvs } from '../theme/lighting';
import { portalMaterial } from '../theme/materials';
import type { Ctx } from '../scenes/context';
import { SCENES } from '../scenes';

export interface FilmOptions { width: number; height: number; samples: number; url: (f: string) => string; shutter?: number; fov?: number }

/** Monta o filme num canvas. `draw(quadro)` é determinístico: o mesmo quadro sai sempre igual. */
export async function createFilm(canvas: HTMLCanvasElement, o: FilmOptions) {
  const [assets] = await Promise.all([loadAssets(o.url), loadFaces(o.url)]);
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
export type Film = Awaited<ReturnType<typeof createFilm>>;
