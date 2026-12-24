import {
  EMPTY_STATE,
  type Alert,
  type AlertsState,
  type EpisodeState,
  type Observation,
} from './types';

/**
 * Motor da central de alertas: função pura, sem React nem armazenamento. Recebe observações das
 * regras e devolve o novo estado e os alertas que merecem aviso agora.
 *
 * - Episódio por chave (regra + carro + assunto): abre, atualiza em silêncio, sobe de nível
 *   (avisa de novo) e fecha só com leitura válida (nível 0). Sem dado (null) nada muda.
 * - Persistência: o novo nível precisa de N amostras seguidas por T ms (`need`).
 * - Reativação dentro do intervalo mínimo reabre o mesmo alerta, sem avisar de novo.
 * - O estado é salvo pelo chamador: reabrir o app não dispara tudo de novo.
 */
export const MAX_ALERTS = 300;
export const MAX_PROCESSED = 400;
/** Intervalo mínimo entre avisos do mesmo assunto que fechou e voltou (ex.: boia oscilando). */
export const DEFAULT_COOLDOWN_MS = 30 * 60_000;

/** Alerta crítico (superaquecimento) que fecha e volta: o silêncio é bem menor. */
export const CRITICAL_COOLDOWN_MS = 5 * 60_000;
const SEVERITY_RANK = { success: 0, info: 1, warning: 2, critical: 3 } as const;

/** Amostras mais afastadas que isto são de outro momento (app fechado, conexão que caiu). */
export const PENDING_MAX_GAP_MS = 120_000;

export interface EngineResult {
  state: AlertsState;
  /** Alertas novos ou que subiram de gravidade agora: candidatos a banner e notificação. */
  fresh: Alert[];
}

const NEW_EPISODE: EpisodeState = { level: 0, alertId: null, pending: null, lastNotifiedAt: null };

export function shouldNotify(obs: Observation, alert: Alert): boolean {
  return obs.notify ?? (alert.severity === 'warning' || alert.severity === 'critical');
}

/**
 * Lembrete por data (IPVA, revisão) recalculado a cada abertura do app: com o mesmo texto não há
 * nada novo, e a hora do aviso não pode andar sozinha.
 */
function sameReminder(alert: Alert, { ruleId, present }: Observation): boolean {
  return (
    (ruleId === 'document.due' || ruleId === 'maintenance.due') &&
    present !== undefined &&
    alert.severity === present.severity &&
    alert.source === present.source &&
    alert.title === present.title &&
    alert.body === present.body &&
    alert.note === present.note
  );
}

export function applyObservations(
  input: AlertsState,
  observations: readonly Observation[],
  now: number,
  cooldownMs = DEFAULT_COOLDOWN_MS,
): EngineResult {
  if (!observations.length) return { state: input, fresh: [] };
  let seq = input.seq;
  const alerts = new Map(input.alerts.map((a) => [a.id, a]));
  const episodes = { ...input.episodes };
  const fresh = new Map<string, Alert>();
  let changed = false;

  const create = (obs: Observation): Alert => {
    const p = obs.present!;
    const alert: Alert = {
      id: `al-${now.toString(36)}-${(++seq).toString(36)}`,
      carId: obs.carId,
      ruleId: obs.ruleId,
      key: obs.key,
      category: obs.category,
      origin: obs.origin,
      status: 'active',
      createdAt: now,
      observedAt: obs.at,
      updatedAt: now,
      occurrences: 1,
      ...p,
    };
    alerts.set(alert.id, alert);
    return alert;
  };

  const present = (alert: Alert, obs: Observation, extra: Partial<Alert> = {}): Alert => {
    // Campos opcionais da apresentação anterior não podem "grudar" (ex.: valor antigo).
    const { sensor, value, unit, code, note, route, ...base } = alert;
    void sensor;
    void value;
    void unit;
    void code;
    void note;
    void route;
    const next: Alert = { ...base, ...obs.present!, observedAt: obs.at, updatedAt: now, ...extra };
    alerts.set(next.id, next);
    return next;
  };

  for (const obs of observations) {
    if (obs.event) {
      if (
        input.alerts.some((a) => a.key === obs.key) ||
        [...alerts.values()].some((a) => a.key === obs.key)
      )
        continue;
      if (!obs.present) continue;
      const alert = create(obs);
      if (shouldNotify(obs, alert)) fresh.set(alert.id, alert);
      changed = true;
      continue;
    }
    const ep: EpisodeState = { ...(episodes[obs.key] ?? NEW_EPISODE) };
    if (obs.level === null) {
      if (ep.pending) {
        // Uma leitura perdida no meio não pode adiar um aviso de superaquecimento.
        ep.pending = ep.pending.missed ? null : { ...ep.pending, missed: true };
        episodes[obs.key] = ep;
        changed = true;
      }
      continue;
    }
    const current = ep.alertId ? alerts.get(ep.alertId) : undefined;
    if (obs.level === ep.level) {
      if (ep.pending) {
        ep.pending = null;
        changed = true;
      }
      if (obs.level > 0 && current && obs.present && !sameReminder(current, obs)) {
        present(current, obs);
        changed = true;
      }
      episodes[obs.key] = ep;
      continue;
    }
    // Candidato a novo nível: precisa se manter.
    const pending =
      ep.pending?.level === obs.level &&
      obs.at - (ep.pending.last ?? ep.pending.since) <= PENDING_MAX_GAP_MS
        ? {
            level: obs.level,
            count: ep.pending.count + 1,
            since: ep.pending.since,
            last: obs.at,
          }
        : { level: obs.level, count: 1, since: obs.at, last: obs.at };
    const need = obs.level === 0 ? { samples: 1, ms: 0 } : (obs.need ?? { samples: 1, ms: 0 });
    changed = true;
    if (pending.count < need.samples || obs.at - pending.since < need.ms) {
      ep.pending = pending;
      episodes[obs.key] = ep;
      continue;
    }
    const prev = ep.level;
    ep.level = obs.level;
    ep.pending = null;

    if (obs.level === 0) {
      if (current && current.status === 'active') {
        const close = obs.close ?? { status: 'resolved' as const };
        const { note: _n, ...rest } = current;
        const closed: Alert = {
          ...rest,
          status: close.status,
          resolvedAt: now,
          updatedAt: now,
          ...(close.note ? { note: close.note } : current.note ? { note: current.note } : {}),
        };
        alerts.set(closed.id, closed);
      }
      episodes[obs.key] = ep;
      continue;
    }
    if (!obs.present) {
      episodes[obs.key] = ep;
      continue;
    }

    if (prev === 0) {
      const recent =
        current &&
        current.archivedAt === undefined &&
        ep.lastNotifiedAt !== null &&
        // Voltou mais grave do que estava: avisa sempre, mesmo logo depois do outro aviso.
        SEVERITY_RANK[obs.present.severity] <= SEVERITY_RANK[current.severity] &&
        now - ep.lastNotifiedAt <
          (obs.present.severity === 'critical'
            ? Math.min(cooldownMs, CRITICAL_COOLDOWN_MS)
            : cooldownMs);
      if (current && recent) {
        // Voltou logo depois de fechar: reabre o mesmo alerta, sem avisar de novo.
        const { resolvedAt: _r, ...rest } = current;
        present({ ...rest, status: 'active', occurrences: current.occurrences + 1 }, obs);
      } else {
        const alert = create(obs);
        ep.alertId = alert.id;
        if (shouldNotify(obs, alert)) {
          fresh.set(alert.id, alert);
          ep.lastNotifiedAt = now;
        }
      }
    } else if (current && obs.level > prev) {
      // Piorou (ex.: 15% → 5%, atenção → crítico): avisa de novo e volta a "não lida".
      const { readAt: _read, ...rest } = current;
      const next = present(rest as Alert, obs);
      if (shouldNotify(obs, next)) {
        fresh.set(next.id, next);
        ep.lastNotifiedAt = now;
      }
    } else if (current) {
      present(current, obs);
    } else {
      const alert = create(obs);
      ep.alertId = alert.id;
    }
    episodes[obs.key] = ep;
  }

  if (!changed) return { state: input, fresh: [] };
  return {
    state: prune({ ...input, seq, alerts: [...alerts.values()], episodes }),
    fresh: [...fresh.values()],
  };
}

/** Mantém no máximo MAX_ALERTS: saem primeiro os arquivados e fechados mais antigos. */
export function prune(state: AlertsState): AlertsState {
  const sorted = [...state.alerts].sort((a, b) => b.updatedAt - a.updatedAt);
  if (sorted.length <= MAX_ALERTS) return { ...state, alerts: sorted };
  const keep = sorted.filter((a) => a.status === 'active' && a.archivedAt === undefined);
  const rest = sorted.filter((a) => !(a.status === 'active' && a.archivedAt === undefined));
  const alerts = [...keep, ...rest].slice(0, MAX_ALERTS).sort((a, b) => b.updatedAt - a.updatedAt);
  const ids = new Set(alerts.map((a) => a.id));
  const episodes: AlertsState['episodes'] = {};
  for (const [k, e] of Object.entries(state.episodes))
    episodes[k] = e.alertId && !ids.has(e.alertId) ? { ...e, alertId: null } : e;
  return { ...state, alerts, episodes };
}

export function markProcessed(state: AlertsState, ids: readonly string[]): AlertsState {
  const fresh = ids.filter((id) => !state.processed.includes(id));
  if (!fresh.length) return state;
  return { ...state, processed: [...fresh, ...state.processed].slice(0, MAX_PROCESSED) };
}

/** Chaves com episódio aberto (nível > 0) que começam com o prefixo. */
export function openKeys(state: AlertsState, prefix: string): string[] {
  return Object.entries(state.episodes)
    .filter(([k, e]) => k.startsWith(prefix) && e.level > 0)
    .map(([k]) => k);
}

/** Carro removido da garagem: somem os alertas e episódios dele. */
export function forgetCar(state: AlertsState, carId: string): AlertsState {
  const alerts = state.alerts.filter((a) => a.carId !== carId);
  const episodes: AlertsState['episodes'] = {};
  const marker = `:${carId}:`;
  for (const [k, e] of Object.entries(state.episodes)) if (!k.includes(marker)) episodes[k] = e;
  if (
    alerts.length === state.alerts.length &&
    Object.keys(episodes).length === Object.keys(state.episodes).length
  )
    return state;
  return { ...state, alerts, episodes };
}

export function markRead(
  state: AlertsState,
  ids: readonly string[] | 'ALL',
  now: number,
): AlertsState {
  let changed = false;
  const alerts = state.alerts.map((a) => {
    if (a.readAt !== undefined || (ids !== 'ALL' && !ids.includes(a.id))) return a;
    changed = true;
    return { ...a, readAt: now };
  });
  return changed ? { ...state, alerts } : state;
}

export function setArchived(
  state: AlertsState,
  id: string,
  archived: boolean,
  now: number,
): AlertsState {
  const alerts = state.alerts.map((a) => {
    if (a.id !== id) return a;
    if (archived) return { ...a, archivedAt: now, readAt: a.readAt ?? now };
    const { archivedAt: _x, ...rest } = a;
    return rest;
  });
  return { ...state, alerts };
}

/** Lê o estado salvo sem confiar nele. Formato estranho = começa do zero. */
export function parseState(json: string | null): AlertsState {
  if (!json) return EMPTY_STATE;
  try {
    const raw = JSON.parse(json) as Partial<AlertsState>;
    if (
      raw.v !== 1 ||
      !Array.isArray(raw.alerts) ||
      typeof raw.episodes !== 'object' ||
      !raw.episodes
    )
      return EMPTY_STATE;
    const alerts = raw.alerts.filter(
      (a): a is Alert =>
        typeof a === 'object' &&
        a !== null &&
        typeof a.id === 'string' &&
        typeof a.key === 'string' &&
        typeof a.title === 'string' &&
        typeof a.createdAt === 'number',
    );
    return {
      v: 1,
      seq: typeof raw.seq === 'number' ? raw.seq : alerts.length,
      alerts: alerts.slice(0, MAX_ALERTS),
      episodes: raw.episodes,
      processed: Array.isArray(raw.processed)
        ? raw.processed.filter((p): p is string => typeof p === 'string').slice(0, MAX_PROCESSED)
        : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}
