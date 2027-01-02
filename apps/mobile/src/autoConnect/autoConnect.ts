import type { ConnectionState, DiagnosticResult } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { isCleanCheck } from '@/obd/cleanCheck';
import type { ObdService, ObdViewState } from '@/obd/ObdService';
import { preferences } from '@/preferences/preferences';

/**
 * Conectar sozinho: quando o app abre (ou volta para a frente), procura o último scanner que
 * ficou pronto e conecta sem toque. Se a pessoa quiser, roda a verificação de sempre logo
 * depois (a "checagem rápida"; só leitura, o mesmo plano do botão "Verificar meu carro").
 *
 * Regras:
 * - Só age quando a conexão está parada (IDLE ou ERROR): nunca atrapalha a tela de conexão.
 * - Só o último scanner que já ficou pronto (`scanner.last`), real ou simulado. Nada é
 *   conectado a um aparelho que a pessoa nunca escolheu.
 * - A checagem rápida só roda com velocidade 0 confirmada (ADR 0026).
 * - Sem o scanner por perto (carro desligado), tenta de novo com intervalo crescente, poucas
 *   vezes, e só com o app aberto.
 */
export interface AutoConnectSettings {
  enabled: boolean;
  quickCheck: boolean;
}

/** Desligado até a pessoa ligar: nada conversa com o carro sem ela pedir (ADR 0026). */
export const DEFAULT_AUTO_SETTINGS: AutoConnectSettings = { enabled: false, quickCheck: false };

/** Esperas entre as tentativas enquanto o app está aberto. Depois disso, desiste até reabrir. */
/** Espera entre ficar pronto e começar a checagem rápida. */
export const CHECK_DELAY_MS = 300;

export const RETRY_DELAYS_MS = [20_000, 60_000, 180_000] as const;

/** Carro desligado: pula a tentativa de 20 s e vai direto às de 60 s e 180 s. */
const VEHICLE_OFF_FIRST_ATTEMPT = 2;

export type AutoStatus =
  | { status: 'OFF' }
  | { status: 'IDLE' }
  /** Sem scanner salvo: precisa conectar uma vez pela tela de conexão. */
  | { status: 'NO_SCANNER' }
  | { status: 'SEARCHING'; attempt: number }
  | { status: 'CONNECTING'; name: string }
  | { status: 'CHECKING'; name: string }
  /** `moving`: a checagem rápida ficou de fora porque o carro estava andando. */
  | { status: 'CONNECTED'; name: string; check: QuickCheck | null; moving?: true }
  | { status: 'WAITING'; nextAt: number; attempt: number }
  | { status: 'GAVE_UP' };

/** Resumo da checagem rápida para o Início e o aviso. Sem nota, sem números de saúde. */
export interface QuickCheck {
  at: number;
  resultId: string;
  /** Códigos confirmados + pendentes + permanentes (sem repetir). */
  faults: number;
  /** A checagem terminou sem ler tudo (ex.: a conexão caiu no meio). */
  partial: boolean;
}

export function summarizeCheck(result: DiagnosticResult, partial: boolean): QuickCheck {
  const codes = new Set(result.dtcs.map((d) => d.code));
  return {
    at: result.finishedAt,
    resultId: result.id,
    faults: codes.size,
    partial: partial || (codes.size === 0 && !isCleanCheck(result)),
  };
}

// ---------- Preferências ----------

const KEY = 'autoconnect.settings' as const;

export function parseAutoSettings(json: string | null): AutoConnectSettings {
  if (!json) return DEFAULT_AUTO_SETTINGS;
  try {
    const raw = JSON.parse(json) as Partial<AutoConnectSettings>;
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_AUTO_SETTINGS.enabled,
      quickCheck:
        typeof raw.quickCheck === 'boolean' ? raw.quickCheck : DEFAULT_AUTO_SETTINGS.quickCheck,
    };
  } catch {
    return DEFAULT_AUTO_SETTINGS;
  }
}

/**
 * Antes o padrão era ligado. Na primeira abertura desta versão, quem já usava um scanner fica
 * como estava; instalação nova começa desligada. Grava a escolha para não decidir de novo.
 */
export function settleAutoSettings(): void {
  if (preferences().get(KEY) !== null) return;
  const inUse = savedScanner() !== null;
  setAutoSettings({ enabled: inUse, quickCheck: inUse });
}

const settingsListeners = new Set<() => void>();
let settingsCache: { json: string | null; value: AutoConnectSettings } | null = null;

export function getAutoSettings(): AutoConnectSettings {
  const json = preferences().get(KEY);
  if (!settingsCache || settingsCache.json !== json)
    settingsCache = { json, value: parseAutoSettings(json) };
  return settingsCache.value;
}

export function setAutoSettings(patch: Partial<AutoConnectSettings>): void {
  preferences().set(KEY, JSON.stringify({ ...getAutoSettings(), ...patch }));
  for (const l of settingsListeners) l();
}

function subscribeSettings(l: () => void) {
  settingsListeners.add(l);
  return () => {
    settingsListeners.delete(l);
  };
}

export function useAutoSettings(): AutoConnectSettings {
  return useSyncExternalStore(subscribeSettings, getAutoSettings, getAutoSettings);
}

/** Último scanner que ficou pronto (id e nome do aparelho Bluetooth). */
export function savedScanner(): { id: string; name: string } | null {
  try {
    const raw = preferences().get('scanner.last');
    if (!raw) return null;
    const v = JSON.parse(raw) as { id?: unknown; name?: unknown };
    return typeof v.id === 'string'
      ? { id: v.id, name: typeof v.name === 'string' ? v.name : '' }
      : null;
  } catch {
    return null;
  }
}

// ---------- Controlador ----------

export interface AutoConnectDeps {
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  /** Chamado quando a checagem rápida termina (aviso dentro do app). */
  onCheck?: (check: QuickCheck, name: string) => void;
}

const defaultDeps: AutoConnectDeps = {
  now: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

type Phase = 'idle' | 'scanning' | 'connecting' | 'checking' | 'done';

export class AutoConnectController {
  private status: AutoStatus = { status: 'IDLE' };
  private phase: Phase = 'idle';
  private attempt = 0;
  private timer: unknown = null;
  private unsubscribe: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly deps: AutoConnectDeps;
  private targetName = '';
  private inspecting = false;
  private disposed = false;
  /** App fora da tela: nenhuma tentativa nova começa. */
  private asleep = false;
  /**
   * Depois de uma pré-compra, o scanner ainda pode estar no carro avaliado: não conecta nem
   * verifica sozinho até a pessoa conectar de novo (senão o resultado iria para o carro dela).
   */
  private held = false;

  constructor(
    private readonly service: ObdService,
    deps: Partial<AutoConnectDeps> = {},
  ) {
    this.deps = { ...defaultDeps, ...deps };
    this.unsubscribe = service.subscribe(this.onService);
  }

  getStatus = (): AutoStatus => this.status;

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  /** O app abriu ou voltou para a frente: começa do zero as tentativas. */
  wake(): void {
    this.asleep = false;
    this.attempt = 0;
    this.clearTimer();
    this.tryNow();
  }

  /** A pessoa tocou em "tentar de novo": vale como conexão pedida por ela. */
  retry(): void {
    this.held = false;
    this.wake();
  }

  /** O app foi para o fundo: para de tentar (a conexão já feita continua). */
  sleep(): void {
    this.asleep = true;
    this.clearTimer();
    if (this.status.status === 'WAITING') this.set({ status: 'IDLE' });
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimer();
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private tryNow(): void {
    const settings = getAutoSettings();
    if (!settings.enabled) return this.set({ status: 'OFF' });
    const state = this.service.getState();
    if (state.mode === 'UNAVAILABLE') return this.set({ status: 'IDLE' });
    const step = state.connection.step;
    if (step === 'READY') {
      // Já conectado (pela pessoa ou por nós): nada a fazer.
      if (this.status.status !== 'CONNECTED' && this.status.status !== 'CHECKING')
        this.set({ status: 'CONNECTED', name: state.connection.device.name, check: null });
      return;
    }
    if (step !== 'IDLE' && step !== 'ERROR') return; // a pessoa está conectando agora
    if (this.held || state.purchaseInspection) return this.set({ status: 'IDLE' });
    const saved = savedScanner();
    if (!saved) return this.set({ status: 'NO_SCANNER' });
    this.attempt++;
    this.phase = 'scanning';
    this.targetName = saved?.name ?? '';
    this.set({ status: 'SEARCHING', attempt: this.attempt });
    this.service.startScan();
  }

  private onService = (): void => {
    const state = this.service.getState();
    const { connection } = state;
    if (state.purchaseInspection) this.inspecting = true;
    else if (this.inspecting) {
      this.inspecting = false;
      this.held = true;
    } else if (this.held && connection.step === 'READY') this.held = false;
    if (this.phase === 'scanning') this.afterScan(connection);
    else if (this.phase === 'connecting') this.afterConnect(state, connection);
    else if (this.phase === 'checking') this.afterCheck(state);
    else if (this.status.status === 'CONNECTED' && connection.step !== 'READY') {
      // Carro desligado com o app aberto (posto, padaria): tenta de novo só mais duas vezes,
      // espaçadas. Se o motor nem chegou a ligar nesta conexão, as tentativas seguem de onde
      // estavam: sem isso, uma central que acorda só para responder ao app nunca descansaria.
      // Qualquer outra queda espera o próximo "abrir o app".
      if (!this.asleep && connection.step === 'ERROR' && connection.code === 'VEHICLE_OFF') {
        this.attempt = this.service.activity().engineSeen
          ? VEHICLE_OFF_FIRST_ATTEMPT
          : Math.max(this.attempt, VEHICLE_OFF_FIRST_ATTEMPT);
        this.retryLater();
      } else this.set({ status: 'IDLE' });
    }
  };

  private afterScan(connection: ConnectionState): void {
    if (connection.step === 'SCANNING') return;
    if (connection.step === 'ERROR') return this.retryLater();
    if (connection.step !== 'DEVICE_FOUND') return;
    const saved = savedScanner();
    const device = connection.devices.find((d) => d.id === saved?.id);
    if (!device) {
      // O scanner salvo não está na lista (desemparelhado). Deixa a lista para a pessoa.
      this.phase = 'idle';
      this.service.cancel();
      return this.set({ status: 'NO_SCANNER' });
    }
    this.phase = 'connecting';
    this.targetName = device.name;
    this.set({ status: 'CONNECTING', name: device.name });
    this.service.connect(device.id);
  }

  private afterConnect(state: ObdViewState, connection: ConnectionState): void {
    if (connection.step === 'ERROR') return this.retryLater();
    if (connection.step !== 'READY') return;
    const name = connection.device.name;
    preferences().set('scanner.last', JSON.stringify({ id: connection.device.id, name }));
    this.phase = 'done';
    if (
      !getAutoSettings().quickCheck ||
      state.purchaseInspection ||
      state.diagnostic.status === 'RUNNING'
    )
      return this.set({ status: 'CONNECTED', name, check: null });
    this.set({ status: 'CHECKING', name });
    // A sessão avisa "pronto" antes de soltar a conexão: começa a checagem no próximo ciclo.
    this.clearTimer();
    this.timer = this.deps.setTimer(() => {
      this.timer = null;
      if (this.service.getState().connection.step !== 'READY') return this.set({ status: 'IDLE' });
      void this.checkIfStopped(name);
    }, CHECK_DELAY_MS);
  }

  private async checkIfStopped(name: string): Promise<void> {
    const before = this.service.getState();
    // Não interrompe o Ao vivo que a pessoa já abriu.
    const speed =
      before.live.status === 'RUNNING'
        ? null
        : await this.service.readSpeedSample().catch(() => null);
    if (this.disposed || this.status.status !== 'CHECKING') return;
    const { connection, diagnostic } = this.service.getState();
    if (connection.step !== 'READY') return this.set({ status: 'IDLE' });
    const kmh = speed?.status === 'OK' ? speed.sample.values.VEHICLE_SPEED : undefined;
    if (kmh !== 0 || diagnostic.status === 'RUNNING')
      return this.set({
        status: 'CONNECTED',
        name,
        check: null,
        ...(kmh !== undefined && kmh > 0 ? { moving: true } : {}),
      });
    this.phase = 'checking';
    this.service.runDiagnostic();
    // Ocupado com outra leitura (Ao vivo, consumo): a verificação não começa. Sem checagem.
    if (this.service.getState().diagnostic.status !== 'RUNNING') {
      this.phase = 'done';
      this.set({ status: 'CONNECTED', name, check: null });
    }
  }

  private afterCheck(state: ObdViewState): void {
    const d = state.diagnostic;
    if (d.status === 'RUNNING') return;
    this.phase = 'done';
    const name = this.targetName;
    let check: QuickCheck | null = null;
    if (d.status === 'DONE') check = summarizeCheck(d.result, false);
    else if (d.status === 'FAILED' && d.result) check = summarizeCheck(d.result, true);
    if (state.connection.step !== 'READY' && !check) return this.set({ status: 'IDLE' });
    this.set({ status: 'CONNECTED', name, check });
    if (check) this.deps.onCheck?.(check, name);
  }

  private retryLater(): void {
    this.phase = 'idle';
    const delay = RETRY_DELAYS_MS[this.attempt - 1];
    if (delay === undefined) return this.set({ status: 'GAVE_UP' });
    const nextAt = this.deps.now() + delay;
    this.set({ status: 'WAITING', nextAt, attempt: this.attempt });
    this.clearTimer();
    this.timer = this.deps.setTimer(() => {
      this.timer = null;
      this.tryNow();
    }, delay);
  }

  private clearTimer(): void {
    if (this.timer !== null) this.deps.clearTimer(this.timer);
    this.timer = null;
  }

  private set(next: AutoStatus): void {
    this.status = next;
    for (const l of this.listeners) l();
  }
}
