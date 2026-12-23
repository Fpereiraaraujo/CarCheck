import type { copy } from '@/copy/pt-BR';

import { R, type Resource } from '../resources/resources';

export interface HomeFeature {
  resource: Resource;
  hint: keyof typeof copy.home.featureHints;
  tint: 'accent' | 'telemetry' | 'ok' | 'attention' | 'violet';
}

/** Principais funções no Início. O Raio-X tem o anel e um cartão só dele. */
export const HOME_FEATURES: readonly HomeFeature[] = [
  { resource: R.diagnostic, hint: 'diagnostic', tint: 'accent' },
  { resource: R.liveShort, hint: 'live', tint: 'telemetry' },
  { resource: R.ai, hint: 'ai', tint: 'violet' },
  { resource: R.purchase, hint: 'purchase', tint: 'attention' },
  { resource: R.battery, hint: 'battery', tint: 'ok' },
  { resource: R.drives, hint: 'drives', tint: 'telemetry' },
  { resource: R.maintenance, hint: 'maintenance', tint: 'attention' },
  { resource: R.history, hint: 'history', tint: 'violet' },
];
