import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

import { parseCatalogPack, parseCatalogValue, type CatalogPack } from './catalog';

/**
 * Onde o catálogo fica no celular: o pacote embutido no app e, se houver, um pacote mais novo
 * instalado depois (guardado em `catalog.pack`). Vale o de versão maior. Lido só quando
 * alguém precisa (o pacote pode ter alguns MB).
 */

let bundledLoader: () => unknown = () => require('../../assets/catalog/catalog.json') as unknown;

let bundled: CatalogPack | null | undefined;
let installedCache: { json: string | null; pack: CatalogPack | null } | null = null;
const listeners = new Set<() => void>();

const EMPTY: CatalogPack = { schema: 1, id: 'empty', version: 0, sources: [], makes: [] };

function bundledPack(): CatalogPack | null {
  if (bundled === undefined) {
    try {
      bundled = parseCatalogValue(bundledLoader());
    } catch {
      bundled = null;
    }
  }
  return bundled;
}

function installedPack(): CatalogPack | null {
  const json = preferences().get('catalog.pack');
  if (!installedCache || installedCache.json !== json)
    installedCache = { json, pack: parseCatalogPack(json) };
  return installedCache.pack;
}

/** O catálogo em uso (vazio se nenhum pacote for válido: aí só existe o cadastro manual). */
export function getCatalog(): CatalogPack {
  const a = bundledPack();
  const b = installedPack();
  if (a && b) return b.version > a.version ? b : a;
  return b ?? a ?? EMPTY;
}

export type InstallResult =
  { ok: true; version: number } | { ok: false; reason: 'INVALID' | 'NOT_NEWER' | 'EMPTY' };

/**
 * Instala um pacote baixado ou importado. Só aceita pacote válido, com veículos e mais novo
 * que o atual; o anterior continua valendo se este for recusado.
 */
export function installCatalogPack(json: string): InstallResult {
  const pack = parseCatalogPack(json);
  if (!pack) return { ok: false, reason: 'INVALID' };
  if (!pack.makes.length) return { ok: false, reason: 'EMPTY' };
  if (pack.version <= getCatalog().version) return { ok: false, reason: 'NOT_NEWER' };
  preferences().set('catalog.pack', JSON.stringify(pack));
  for (const l of listeners) l();
  return { ok: true, version: pack.version };
}

/** Volta para o pacote embutido no app. */
export function removeInstalledCatalog(): void {
  preferences().remove('catalog.pack');
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCatalog(): CatalogPack {
  return useSyncExternalStore(subscribe, getCatalog, getCatalog);
}

/** Testes: troca o pacote embutido. */
export function setBundledCatalogForTests(value: unknown): void {
  bundledLoader = () => value;
  bundled = undefined;
  installedCache = null;
}
