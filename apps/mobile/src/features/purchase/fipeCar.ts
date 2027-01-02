import { normalizeText, searchByName, type CatalogPack } from '@/catalog/catalog';

import { getCatalog } from '@/catalog/store';

import type { FipeOption, FipeReference } from './marketPrice';
import type { PurchaseDraft } from './purchaseDraft';

/** O que já se sabe do carro procurado: o da garagem ou o candidato do laudo. */
export interface KnownCar {
  make: string;
  model: string;
  year: number | null;
}

const words = (text: string) =>
  normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * Marca do carro na lista da FIPE, que escreve do jeito dela ("Kia Motors", "VW - VolksWagen",
 * "GM - Chevrolet"). Na dúvida entre duas, devolve null e a pessoa escolhe.
 */
export function findBrand(brands: readonly FipeOption[], make: string): FipeOption | null {
  const wanted = words(make);
  if (!wanted.length) return null;
  const exact = brands.filter((b) => words(b.name).join(' ') === wanted.join(' '));
  if (exact.length === 1) return exact[0]!;
  const close = brands.filter((b) => {
    const name = words(b.name);
    return wanted.every((w) => name.includes(w));
  });
  return close.length === 1 ? close[0]! : null;
}

/** O catálogo escreve "Novo Gol" e "Fox (2017)"; a FIPE, só "Gol" e "Fox". */
const nameWords = (model: string) =>
  words(model.replace(/\(.*$/, '')).filter((w) => !/^(novo|nova|new)$/.test(w));

/** Busca inicial na lista de modelos: o nome do modelo, se a tabela tiver algum parecido. */
export function modelQuery(models: readonly FipeOption[], model: string): string {
  const text = model.trim();
  if (!text) return '';
  if (searchByName(models, text, (m) => m.name).length) return text;
  const first = nameWords(text)[0] ?? '';
  return first && searchByName(models, first, (m) => m.name).length ? first : '';
}

/** A cotação parece ser de outro carro que não o informado? Campo vazio não conta. */
export function differsFrom(
  quote: { description: string; modelYear: number },
  car: KnownCar,
): boolean {
  const description = words(quote.description);
  const missing = (names: string[]) =>
    names.length > 0 && !names.some((name) => description.includes(name));
  return (
    (car.year !== null && quote.modelYear !== car.year) ||
    missing(words(car.make)) ||
    missing(nameWords(car.model))
  );
}

/** Separa "Kia Motors Cerato 1.6 16V Aut." em marca, modelo e versão, com os nomes do catálogo. */
export function carFromDescription(
  description: string,
  pack: CatalogPack,
): { make: string; model: string; version: string } {
  const parts = description.trim().split(/\s+/);
  const keys = parts.map((part) => words(part).join(' '));
  /** Posição logo depois do nome, procurado como palavras seguidas. */
  const after = (name: string, from: number): number => {
    const wanted = name.split(/\s+/).map((w) => words(w).join(' '));
    for (let i = from; i + wanted.length <= keys.length; i++)
      if (wanted.every((w, j) => keys[i + j] === w)) return i + wanted.length;
    return -1;
  };
  let best: { make: string; model: string; version: string; length: number } | null = null;
  for (const make of pack.makes) {
    const start = after(make.name, 0);
    // A marca vem no começo ("GM - Chevrolet" tem duas palavras antes do nome).
    if (start < 0 || start > make.name.split(/\s+/).length + 2) continue;
    for (const model of make.models) {
      const end = after(model.name, start);
      // Entre a marca e o modelo só cabe um complemento da marca ("Kia Motors").
      if (end < 0 || end - model.name.split(/\s+/).length > start + 1) continue;
      if (!best || model.name.length > best.length)
        best = {
          make: make.name,
          model: model.name,
          version: parts.slice(end).join(' '),
          length: model.name.length,
        };
    }
  }
  return best
    ? { make: best.make, model: best.model, version: best.version }
    : { make: '', model: description.trim(), version: '' };
}

const MAX_FIELD = 40;

/**
 * O que a cotação muda na avaliação: liga o valor ao laudo e completa os dados do carro que
 * estavam vazios. Sem `current`, os dados do carro passam a ser os da tabela.
 */
export function quotePatch(
  quote: { reference: FipeReference; brandId: string | null; modelId: string | null },
  current: PurchaseDraft | null,
  at: number,
): Partial<PurchaseDraft> {
  const { reference } = quote;
  const car = carFromDescription(reference.description, getCatalog());
  const keep = (typed: string | undefined, value: string) =>
    typed?.trim() ? typed : value.slice(0, MAX_FIELD);
  // "Zero km" chega como 32000: não é um ano.
  const year = reference.modelYear < 3000 ? String(reference.modelYear) : '';
  return {
    fipe: { reference, brandId: quote.brandId, modelId: quote.modelId, verifiedAt: at },
    fipeManual: '',
    make: keep(current?.make, car.make),
    model: keep(current?.model, car.model),
    version: keep(current?.version, car.version),
    year: keep(current?.year, year),
    fuel: keep(current?.fuel, reference.fuel),
  };
}
