import { R, type Resource } from '../resources/resources';

export type ToolGroup = 'scanner' | 'driving' | 'care';

/**
 * Ferramentas à vista no Início, por momento de uso (4 por fileira). Compra, FIPE, IA e Raio-X
 * têm cartão próprio acima, os alertas ficam no sino, e não se repetem aqui. O resto fica em "Ver tudo".
 */
export const HOME_TOOLS: readonly { group: ToolGroup; items: readonly Resource[] }[] = [
  {
    group: 'scanner',
    items: [
      R.expanded,
      R.battery,
      // Na versão da loja a procura de módulos fica escondida; entra o estilo de direção.
      process.env.EXPO_PUBLIC_CARCHECK_STORE === '1' ? R.style : R.modules,
      R.centralTests,
      R.clear,
      R.history,
      R.recordings,
      R.monitor,
    ],
  },
  { group: 'driving', items: [R.hud, R.performance, R.drives, R.consumption] },
  { group: 'care', items: [R.maintenance, R.documents, R.expenses, R.fuelup] },
];
