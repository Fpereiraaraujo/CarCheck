import type * as THREE from 'three';
import type { Assets } from '../components/assets';
import type { Stage } from '../motion/stage';
import type { Envs } from '../theme/lighting';

/** O que toda cena recebe para se montar. */
export interface Ctx { stage: Stage; envs: Envs; assets: Assets; portal: () => THREE.ShaderMaterial }
