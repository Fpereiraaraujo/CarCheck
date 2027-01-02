import type { AlertCategory, AlertSeverity } from '@/alerts/types';

/**
 * Canais de notificação do Android, um por categoria (ADR 0019). A pessoa ajusta som, vibração e
 * tela de bloqueio de cada canal nas configurações do Android; o app só escolhe o padrão.
 * Depois de criado, o Android não deixa o app mudar a importância de um canal: para mudar,
 * crie um id novo e apague o antigo em LEGACY_CHANNELS.
 */
export type ChannelId =
  | 'alertas-criticos'
  | 'alertas-falhas-v2'
  | 'alertas-combustivel-v2'
  | 'alertas-temperatura-v2'
  | 'alertas-eletrica-v2'
  | 'alertas-limites-v2'
  | 'alertas-conexao-v2'
  | 'viagens'
  | 'manutencao'
  | 'avisos'
  | 'monitoramento';

export type ChannelImportance = 'MAX' | 'HIGH' | 'DEFAULT' | 'LOW';

export interface ChannelSpec {
  id: ChannelId;
  importance: ChannelImportance;
  /** Mostrar o conteúdo na tela de bloqueio (nada pessoal: só o carro e o alerta). */
  lockscreen: 'PUBLIC' | 'PRIVATE';
  /** Vibração própria (pausa, vibra, pausa...), para reconhecer sem olhar o celular. */
  vibration?: readonly number[];
}

/** Sem isto o canal nasce sem vibrar, e depois só a pessoa consegue mudar no Android. */
const BUZZ = [0, 300, 200, 300];

export const CHANNELS: readonly ChannelSpec[] = [
  // Superaquecimento: pede para parar o carro, então precisa ser percebido dirigindo.
  {
    id: 'alertas-criticos',
    importance: 'MAX',
    lockscreen: 'PUBLIC',
    vibration: [0, 600, 250, 600, 250, 600],
  },
  { id: 'alertas-temperatura-v2', importance: 'HIGH', lockscreen: 'PUBLIC', vibration: BUZZ },
  { id: 'alertas-falhas-v2', importance: 'HIGH', lockscreen: 'PUBLIC', vibration: BUZZ },
  { id: 'alertas-eletrica-v2', importance: 'HIGH', lockscreen: 'PUBLIC', vibration: BUZZ },
  { id: 'alertas-combustivel-v2', importance: 'DEFAULT', lockscreen: 'PUBLIC', vibration: BUZZ },
  { id: 'alertas-limites-v2', importance: 'DEFAULT', lockscreen: 'PUBLIC', vibration: BUZZ },
  { id: 'alertas-conexao-v2', importance: 'DEFAULT', lockscreen: 'PUBLIC' },
  { id: 'viagens', importance: 'DEFAULT', lockscreen: 'PRIVATE' },
  { id: 'manutencao', importance: 'DEFAULT', lockscreen: 'PRIVATE' },
  { id: 'avisos', importance: 'DEFAULT', lockscreen: 'PRIVATE' },
  // Notificação fixa do serviço em primeiro plano; o módulo nativo também cria este canal.
  { id: 'monitoramento', importance: 'LOW', lockscreen: 'PUBLIC' },
];

/** Canal único de 19/12 e os canais que o Android criou sem vibração (até 24/12). */
export const LEGACY_CHANNELS = [
  'alertas',
  'alertas-falhas',
  'alertas-combustivel',
  'alertas-temperatura',
  'alertas-eletrica',
  'alertas-limites',
  'alertas-conexao',
] as const;

const BY_CATEGORY: Record<AlertCategory, ChannelId> = {
  diagnostic: 'alertas-falhas-v2',
  fuel: 'alertas-combustivel-v2',
  temperature: 'alertas-temperatura-v2',
  electrical: 'alertas-eletrica-v2',
  sensor: 'alertas-limites-v2',
  connection: 'alertas-conexao-v2',
  maintenance: 'manutencao',
  trip: 'viagens',
  service: 'avisos',
};

export function channelFor(category: AlertCategory, severity?: AlertSeverity): ChannelId {
  return severity === 'critical' ? 'alertas-criticos' : BY_CATEGORY[category];
}

/** Críticos furam o limite de quantidade (ver gate.ts). */
export function isUrgent(severity: AlertSeverity): boolean {
  return severity === 'critical';
}
