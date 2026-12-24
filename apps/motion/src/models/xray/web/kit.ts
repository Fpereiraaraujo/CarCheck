import * as THREE from 'three';

import type { PartId } from '../src/parts';
import { flowMaterial } from './materials';
import { tube } from './shapes';

export type V3 = readonly [number, number, number];

export interface Part {
  id: PartId;
  group: THREE.Group;
  anchor: THREE.Vector3;
  explode: THREE.Vector3;
  materials: { material: THREE.Material; opacity: number; transparent: boolean }[];
  /** Mangueiras e fios da peça: somem quando o motor é desmontado. */
  flows: THREE.ShaderMaterial[];
  /** 1 = normal, 0 = invisível (outra peça ou outro sistema em destaque). */
  shown: number;
}

export const cyl = (r: number, h: number, seg = 28, r2 = r) =>
  new THREE.CylinderGeometry(r2, r, h, seg);
export const alongZ = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
export const alongX = (g: THREE.BufferGeometry) => g.rotateZ(Math.PI / 2);

/** Ferramentas para montar as peças; cada peça é um grupo com o próprio id. */
export class Kit {
  readonly root = new THREE.Group();
  readonly parts = new Map<PartId, Part>();
  /** Materiais que mudam de cor a cada quadro: não podem ser clonados no fim. */
  private readonly live = new Set<THREE.Material>();
  private readonly unmanaged = new Set<THREE.Material>();

  part(id: PartId, explode: V3 = [0, 0, 0]): THREE.Group {
    const known = this.parts.get(id);
    if (known) return known.group;
    const group = new THREE.Group();
    group.userData.part = id;
    this.root.add(group);
    this.parts.set(id, {
      id,
      group,
      anchor: new THREE.Vector3(),
      explode: new THREE.Vector3(...explode),
      materials: [],
      flows: [],
      shown: 1,
    });
    return group;
  }

  put(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, at: V3 = [0, 0, 0]) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...at);
    g.add(m);
    return m;
  }

  /** Tubo ou fio com pulsos correndo por dentro. */
  flow(id: PartId, points: V3[], radius: number, color: number, repeat = 6) {
    const material = flowMaterial(color, repeat);
    const group = this.part(id);
    group.add(new THREE.Mesh(tube(points, radius, 64), material));
    this.parts.get(id)?.flows.push(material);
    return material;
  }

  /** Cor controlada pela animação. */
  animated<M extends THREE.Material>(material: M): M {
    this.live.add(material);
    return material;
  }

  /** Cor e opacidade controladas só pela animação. */
  selfManaged<M extends THREE.Material>(material: M): M {
    this.live.add(material);
    this.unmanaged.add(material);
    return material;
  }

  /** Separa os materiais de cada peça e acha o centro dela, com tudo na posição montada. */
  finish(anchors: Partial<Record<PartId, V3>> = {}): void {
    this.root.updateMatrixWorld(true);
    for (const p of this.parts.values()) {
      const seen = new Map<THREE.Material, THREE.Material>();
      p.group.traverse((o) => {
        const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
        if (!mesh.isMesh || p.flows.includes(mesh.material as THREE.ShaderMaterial)) return;
        // Cada peça tem os próprios materiais: destacar uma não mexe nas outras.
        const base = mesh.material;
        const own = seen.get(base) ?? (this.live.has(base) ? base : base.clone());
        if (!seen.has(base)) {
          seen.set(base, own);
          if (!this.unmanaged.has(own))
            p.materials.push({
              material: own,
              opacity: own.opacity,
              transparent: own.transparent,
            });
        }
        mesh.material = own;
      });
      const at = anchors[p.id];
      if (at) p.anchor.set(...at);
      else new THREE.Box3().setFromObject(p.group).getCenter(p.anchor);
    }
  }
}

/** Libera a memória da placa de vídeo de tudo o que está dentro de `root`. */
export function disposeTree(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) for (const m of [mesh.material].flat()) materials.add(m);
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  root.removeFromParent();
}
