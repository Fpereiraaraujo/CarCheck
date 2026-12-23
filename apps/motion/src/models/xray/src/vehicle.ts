import type { PartId } from './parts';

export const BODY_TYPES = ['sedan', 'hatch', 'suv', 'pickup', 'van'] as const;
export type BodyType = (typeof BODY_TYPES)[number];
export type CylinderCount = 3 | 4;

/**
 * Configuração visual genérica. Não é o projeto do carro cadastrado: a pessoa escolhe o que mais
 * parece com o dela. V6, V8, híbridos e elétricos ainda não têm desenho.
 */
export interface VehicleShape {
  body: BodyType;
  /** Cilindros em linha. */
  cylinders: CylinderCount;
  turbo: boolean;
}

export const DEFAULT_SHAPE: VehicleShape = { body: 'sedan', cylinders: 4, turbo: false };

export function parseShape(value: unknown): VehicleShape {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return {
    body: BODY_TYPES.find((b) => b === raw.body) ?? DEFAULT_SHAPE.body,
    cylinders: raw.cylinders === 3 ? 3 : 4,
    turbo: raw.turbo === true,
  };
}

/** O desenho desta configuração tem esta peça? */
export function hasPart(shape: VehicleShape, part: PartId): boolean {
  if (part === 'turbo') return shape.turbo;
  if (part === 'cyl4' || part === 'inj4') return shape.cylinders === 4;
  return true;
}
