import type { DataOrigin, Unit } from '@carcheck/obd-core';

/**
 * Central de alertas (pedido de 19/12/2026). Tipos do domínio, sem React.
 * Ler uma notificação não resolve o problema: `readAt` e `status` são independentes.
 */
export type AlertSeverity = 'info' | 'success' | 'warning' | 'critical';

export type AlertCategory =
  | 'fuel'
  | 'temperature'
  | 'electrical'
  | 'sensor'
  | 'maintenance'
  | 'diagnostic'
  | 'connection'
  /** Resumo da viagem que terminou (ADR 0028). */
  | 'trip'
  /** Avisos do CarCheck vindos do servidor (FCM, ADR 0019). */
  | 'service';

export const ALERT_CATEGORIES: readonly AlertCategory[] = [
  'diagnostic',
  'fuel',
  'temperature',
  'electrical',
  'sensor',
  'maintenance',
  'connection',
  'trip',
  'service',
];

/**
 * active: a condição continua. resolved: novas leituras válidas mostraram que acabou.
 * unconfirmed: deixou de aparecer, mas isso não confirma reparo (códigos de falha).
 */
export type AlertStatus = 'active' | 'resolved' | 'unconfirmed';

/** De onde veio o dado: central do carro, scanner (ATRV), informado pelo usuário, calculado. */
export type AlertSource = 'ecu' | 'scanner' | 'manual' | 'calculated' | 'scheduled' | 'remote';

export type RuleId =
  | 'fuel.low'
  | 'temperature.high'
  | 'electrical.charging'
  | 'sensor.limit'
  | 'dtc.new'
  | 'dtc.mil'
  | 'monitor.stopped'
  | 'drive.done'
  | 'remote.message'
  | 'diagnostic.done'
  | 'maintenance.due'
  | 'maintenance.done'
  | 'document.due'
  | 'connection.lost';

export interface Alert {
  id: string;
  /** Carro da garagem; 'demo' para dados simulados; 'default' sem carro cadastrado. */
  carId: string;
  ruleId: RuleId;
  /** Chave de deduplicação: regra + carro + assunto (ex.: código, item, sensor). */
  key: string;
  title: string;
  body: string;
  severity: AlertSeverity;
  category: AlertCategory;
  status: AlertStatus;
  source: AlertSource;
  origin: DataOrigin;
  sensor?: string;
  value?: number;
  unit?: Unit;
  code?: string;
  /** Limitação ou cuidado a mostrar no detalhe (ex.: "referência genérica"). */
  note?: string;
  /** Tela relacionada (rota do expo-router). */
  route?: string;
  createdAt: number;
  /** Quando o dado que sustenta o alerta foi lido. */
  observedAt: number;
  updatedAt: number;
  readAt?: number;
  archivedAt?: number;
  resolvedAt?: number;
  /** Quantas vezes o mesmo assunto voltou a acontecer (reativações). */
  occurrences: number;
}

/** O que a regra quer mostrar quando a condição está ativa. */
export interface AlertPresentation {
  title: string;
  body: string;
  severity: AlertSeverity;
  source: AlertSource;
  sensor?: string;
  value?: number;
  unit?: Unit;
  code?: string;
  note?: string;
  route?: string;
}

/**
 * Saída de uma regra para um assunto. `level`: null = sem dado válido agora (não muda nada:
 * um alerta aberto não some porque a comunicação caiu); 0 = condição ausente, confirmada por
 * leitura válida; 1+ = condição presente, quanto maior mais séria.
 */
export interface Observation {
  key: string;
  ruleId: RuleId;
  category: AlertCategory;
  carId: string;
  origin: DataOrigin;
  at: number;
  level: number | null;
  present?: AlertPresentation;
  /**
   * Quantas amostras seguidas e por quanto tempo o novo nível precisa se manter antes de valer
   * (padrão: 1 amostra, 0 ms). Leituras isoladas de boia ou sensor não disparam sozinhas.
   */
  need?: { samples: number; ms: number };
  /** Como fechar (padrão 'resolved'); códigos de falha fecham como 'unconfirmed'. */
  close?: { status: Exclude<AlertStatus, 'active'>; note?: string };
  /** Evento único (ex.: verificação concluída): cria um alerta por chave e nunca reabre. */
  event?: boolean;
  /** Pode notificar fora do app (padrão: warning e critical). */
  notify?: boolean;
}

export interface EpisodeState {
  level: number;
  alertId: string | null;
  pending: {
    level: number;
    count: number;
    since: number;
    /** Última amostra que confirmou o nível. */
    last?: number;
    /** Já houve uma leitura sem dado no meio: a segunda seguida zera a contagem. */
    missed?: true;
  } | null;
  lastNotifiedAt: number | null;
}

export interface AlertsState {
  v: 1;
  seq: number;
  alerts: Alert[];
  episodes: Record<string, EpisodeState>;
  /** Ids já processados (verificações, serviços), para não gerar de novo ao reabrir o app. */
  processed: string[];
}

export const EMPTY_STATE: AlertsState = { v: 1, seq: 0, alerts: [], episodes: {}, processed: [] };

export const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 3,
  warning: 2,
  info: 1,
  success: 0,
};
