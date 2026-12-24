import {
  parseGearbox,
  resolveSelection,
  type GearboxKind,
  type CatalogPack,
  type CatalogMake,
  type CatalogModel,
  type CatalogVersion,
} from '@/catalog/catalog';
import type { Car, Vehicle } from '@/vehicle/vehicle';

export type WizardStep = 'welcome' | 'make' | 'model' | 'year' | 'version' | 'confirm' | 'manual';

export interface WizardState {
  step: WizardStep;
  makeId: string | null;
  modelId: string | null;
  year: number | null;
  versionId: string | null;
  /** Passo de onde a pessoa saiu para o cadastro manual: é para lá que o voltar leva. */
  manualFrom?: WizardStep;
}

/** Passos com barra de progresso (boas-vindas e cadastro manual ficam fora da contagem). */
export const PROGRESS_STEPS: readonly WizardStep[] = [
  'make',
  'model',
  'year',
  'version',
  'confirm',
];

const blank = (step: WizardStep): WizardState => ({
  step,
  makeId: null,
  modelId: null,
  year: null,
  versionId: null,
});

/**
 * Por onde começar. Catálogo vazio: direto para o cadastro manual. Editando um carro que veio
 * do catálogo e ainda existe nele: abre na conferência, com tudo marcado.
 */
export function initialWizard(
  pack: CatalogPack,
  opts: { welcome: boolean; car?: Car | null; manual?: boolean },
): WizardState {
  if (opts.welcome) return blank('welcome');
  if (opts.manual || !pack.makes.length) return blank('manual');
  const ref = opts.car?.catalog;
  if (ref && ref.packId === pack.id && opts.car?.year) {
    const sel = {
      makeId: ref.makeId,
      modelId: ref.modelId,
      year: opts.car.year,
      versionId: ref.versionId,
    };
    if (resolveSelection(pack, sel)) return { step: 'confirm', ...sel };
  }
  return blank('make');
}

/** Primeiro passo depois das boas-vindas. */
export function afterWelcome(pack: CatalogPack): WizardState {
  return blank(pack.makes.length ? 'make' : 'manual');
}

export function chooseMake(s: WizardState, makeId: string): WizardState {
  return s.makeId === makeId && s.modelId
    ? { ...s, step: 'model' }
    : { step: 'model', makeId, modelId: null, year: null, versionId: null };
}

export function chooseModel(s: WizardState, modelId: string): WizardState {
  return s.modelId === modelId && s.year !== null
    ? { ...s, step: 'year' }
    : { ...s, step: 'year', modelId, year: null, versionId: null };
}

export function chooseYear(s: WizardState, year: number): WizardState {
  return s.year === year && s.versionId
    ? { ...s, step: 'version' }
    : { ...s, step: 'version', year, versionId: null };
}

export function chooseVersion(s: WizardState, versionId: string): WizardState {
  return { ...s, step: 'confirm', versionId };
}

/** "Não encontrei meu carro": vai para o manual sem perder o que já foi escolhido. */
export function toManual(s: WizardState): WizardState {
  return { ...s, step: 'manual', manualFrom: s.step };
}

/** Voltar um passo; null quando não há passo anterior (sai da tela). */
export function previousStep(s: WizardState, hasWelcome: boolean): WizardState | null {
  const order: WizardStep[] = ['make', 'model', 'year', 'version', 'confirm'];
  if (s.step === 'welcome') return null;
  if (s.step === 'manual' && s.manualFrom) return { ...s, step: s.manualFrom };
  if (s.step === 'manual') return hasWelcome ? { ...s, step: 'welcome' } : null;
  const i = order.indexOf(s.step);
  if (i > 0) return { ...s, step: order[i - 1]! };
  return hasWelcome ? { ...s, step: 'welcome' } : null;
}

export interface Picked {
  make: CatalogMake | null;
  model: CatalogModel | null;
  version: CatalogVersion | null;
}

export function picked(pack: CatalogPack, s: WizardState): Picked {
  const make = pack.makes.find((m) => m.id === s.makeId) ?? null;
  const model = make?.models.find((m) => m.id === s.modelId) ?? null;
  const year = model?.years.find((y) => y.year === s.year) ?? null;
  const version = year?.versions.find((v) => v.id === s.versionId) ?? null;
  return { make, model, version };
}

/**
 * O carro a salvar a partir da escolha no catálogo. Copia só o que a fonte trouxe; o que ela
 * não traz fica vazio (a pessoa completa depois, se quiser).
 */
export function vehicleFromSelection(pack: CatalogPack, s: WizardState): Vehicle | null {
  if (!s.makeId || !s.modelId || s.year === null || !s.versionId) return null;
  const r = resolveSelection(pack, {
    makeId: s.makeId,
    modelId: s.modelId,
    year: s.year,
    versionId: s.versionId,
  });
  if (!r) return null;
  return {
    make: r.make.name,
    model: r.model.name,
    year: r.year.year,
    version: r.version.name,
    engine: r.version.engine ?? '',
    transmission: r.version.transmission,
    fuel: r.version.fuel,
    catalog: {
      packId: pack.id,
      makeId: r.make.id,
      modelId: r.model.id,
      versionId: r.version.id,
    },
  };
}

/** O que já foi escolhido vira o começo do cadastro manual ("não encontrei meu carro"). */
export function manualSeed(pack: CatalogPack, s: WizardState): Partial<Vehicle> {
  const p = picked(pack, s);
  const seed: Partial<Vehicle> = {};
  if (p.make) seed.make = p.make.name;
  if (p.model) seed.model = p.model.name;
  if (s.year !== null && p.model) seed.year = s.year;
  return seed;
}

/** "Automático de 6 marchas", "Dupla embreagem de 7 marchas", "CVT". */
export function gearboxLabel(
  code: string | undefined,
  labels: Record<GearboxKind, string>,
  gears: (label: string, n: number) => string,
): string | null {
  const g = code ? parseGearbox(code) : null;
  if (!g) return null;
  const label = labels[g.kind];
  return g.gears && g.kind !== 'CVT' ? gears(label, g.gears) : label;
}
