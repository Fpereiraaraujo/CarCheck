import type { AlertCategory, AlertSeverity } from '@/alerts/types';

/**
 * Canais de notificação do Android, um por categoria (ADR 0019). A pessoa ajusta som, vibração e
 * tela de bloqueio de cada canal nas configurações do Android; o app só escolhe o padrão.
 * Depois de criado, o Android não deixa o app mudar a importância de um canal: para mudar,
 * crie um id novo e apague o antigo em LEGACY_CHANNELS.
 */
export type ChannelId =
  | 'alertas-falhas'
  | 'alertas-combustivel'
  | 'alertas-temperatura'
  | 'alertas-eletrica'
  | 'alertas-limites'
  | 'alertas-conexao'
  | 'manutencao'
  | 'avisos'
  | 'monitoramento';

export type ChannelImportance = 'HIGH' | 'DEFAULT' | 'LOW';

export interface ChannelSpec {
  id: ChannelId;
  importance: ChannelImportance;
  /** Mostrar o conteúdo na tela de bloqueio (nada pessoal: só o carro e o alerta). */
  lockscreen: 'PUBLIC' | 'PRIVATE';
}

export const CHANNELS: readonly ChannelSpec[] = [
  { id: 'alertas-temperatura', importance: 'HIGH', lockscreen: 'PUBLIC' },
  { id: 'alertas-falhas', importance: 'HIGH', lockscreen: 'PUBLIC' },
  { id: 'alertas-eletrica', importance: 'HIGH', lockscreen: 'PUBLIC' },
  { id: 'alertas-combustivel', importance: 'DEFAULT', lockscreen: 'PUBLIC' },
  { id: 'alertas-limites', importance: 'DEFAULT', lockscreen: 'PUBLIC' },
  { id: 'alertas-conexao', importance: 'DEFAULT', lockscreen: 'PUBLIC' },
  { id: 'manutencao', importance: 'DEFAULT', lockscreen: 'PRIVATE' },
  { id: 'avisos', importance: 'DEFAULT', lockscreen: 'PRIVATE' },
  // Notificação fixa do serviço em primeiro plano; o módulo nativo também cria este canal.
  { id: 'monitoramento', importance: 'LOW', lockscreen: 'PUBLIC' },
];

/** Canal único das versões antigas (central de 19/12). */
export const LEGACY_CHANNELS = ['alertas'] as const;

const BY_CATEGORY: Record<AlertCategory, ChannelId> = {
  diagnostic: 'alertas-falhas',
  fuel: 'alertas-combustivel',
  temperature: 'alertas-temperatura',
  electrical: 'alertas-eletrica',
  sensor: 'alertas-limites',
  connection: 'alertas-conexao',
  maintenance: 'manutencao',
  service: 'avisos',
};

export function channelFor(category: AlertCategory): ChannelId {
  return BY_CATEGORY[category];
}

/** Críticos furam o limite de quantidade (ver gate.ts). */
export function isUrgent(severity: AlertSeverity): boolean {
  return severity === 'critical';
}
