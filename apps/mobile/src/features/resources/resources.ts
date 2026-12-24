import type { Href } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import type { IconName } from '@/design-system/tokens';

export type ResourceKey = Extract<keyof typeof copy.features.items, string>;
export type ResourceGroup = Extract<keyof typeof copy.features.groups, string>;

export interface Resource {
  key: ResourceKey;
  icon: IconName;
  href: Href;
  /** Abas abrem com `navigate` (sem empilhar outra cópia da aba). */
  tab?: boolean;
}

export const R: Record<ResourceKey, Resource> = {
  diagnostic: { key: 'diagnostic', icon: 'scan-outline', href: '/resultado', tab: true },
  clear: { key: 'clear', icon: 'trash-outline', href: '/apagar-codigos' },
  // A procura de airbag e ABS (ADR 0012, só leitura) fica no teste do scanner.
  modules: { key: 'modules', icon: 'shield-checkmark-outline', href: '/teste-scanner' },
  live: { key: 'live', icon: 'speedometer-outline', href: '/ao-vivo', tab: true },
  liveShort: { key: 'liveShort', icon: 'speedometer-outline', href: '/ao-vivo', tab: true },
  performance: { key: 'performance', icon: 'stopwatch-outline', href: '/desempenho' },
  drives: { key: 'drives', icon: 'map-outline', href: '/viagens' },
  // A consulta da FIPE fica no laudo de compra.
  fipe: { key: 'fipe', icon: 'cash-outline', href: '/comprar' },
  documents: { key: 'documents', icon: 'calendar-outline', href: '/documentos' },
  maintenance: { key: 'maintenance', icon: 'construct-outline', href: '/manutencao' },
  fuelup: { key: 'fuelup', icon: 'water-outline', href: '/abastecimentos' },
  purchase: { key: 'purchase', icon: 'pricetag-outline', href: '/comprar' },
  history: { key: 'history', icon: 'time-outline', href: '/historico' },
  battery: { key: 'battery', icon: 'battery-half-outline', href: '/bateria' },
  ai: { key: 'ai', icon: 'sparkles-outline', href: '/ia', tab: true },
  consumption: { key: 'consumption', icon: 'leaf-outline', href: '/consumo' },
  expenses: { key: 'expenses', icon: 'wallet-outline', href: '/gastos' },
  alerts: { key: 'alerts', icon: 'notifications-outline', href: '/alertas' },
  hud: { key: 'hud', icon: 'phone-landscape-outline', href: '/hud' },
  style: { key: 'style', icon: 'analytics-outline', href: '/viagens/estilo' },
  recordings: { key: 'recordings', icon: 'recording-outline', href: '/sessoes' },
  centralTests: { key: 'centralTests', icon: 'flask-outline', href: '/testes-central' },
  monitor: { key: 'monitor', icon: 'eye-outline', href: '/monitoramento' },
  xray: { key: 'xray', icon: 'cube-outline', href: '/raio-x' },
  help: { key: 'help', icon: 'help-circle-outline', href: '/ajuda' },
};

/** Tudo que o app faz, por grupo (tela Recursos). Os 4 primeiros grupos seguem o desenho. */
export const RESOURCE_GROUPS: readonly { group: ResourceGroup; items: readonly Resource[] }[] = [
  {
    group: 'health',
    // Na versão da loja a procura de módulos fica escondida, então o atalho também sai.
    items:
      process.env.EXPO_PUBLIC_CARCHECK_STORE === '1'
        ? [R.diagnostic, R.clear]
        : [R.diagnostic, R.clear, R.modules],
  },
  { group: 'live', items: [R.live, R.performance, R.drives] },
  { group: 'money', items: [R.fipe, R.maintenance, R.fuelup] },
  { group: 'records', items: [R.purchase, R.history, R.battery] },
  {
    group: 'more',
    items: [
      R.xray,
      R.ai,
      R.consumption,
      R.expenses,
      R.documents,
      R.alerts,
      R.style,
      R.recordings,
      R.hud,
      R.centralTests,
      R.monitor,
      R.help,
    ],
  },
];

export function resourceLabel(r: Resource): string {
  return copy.features.items[r.key];
}

/** Busca sem acento e sem diferença de maiúsculas. */
export function matchesResource(r: Resource, query: string): boolean {
  const norm = (t: string) =>
    t
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const q = norm(query.trim());
  return q === '' || norm(resourceLabel(r)).includes(q);
}
