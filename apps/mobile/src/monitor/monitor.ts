import type { DataOrigin, WatchOutcome } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import type { ObdService } from '@/obd/ObdService';
import { claimScanner, releaseScanner, scannerClaimed } from '@/obd/scannerLoops';

import type { MonitorNativeModule, NativeStopReason } from './nativeMonitor';
import { setBackgroundTimers } from './timers';

/**
 * Monitoramento em segundo plano (ADR 0019). Começa por um toque da pessoa ou, com "Continuar
 * lendo ao dirigir" ligado, quando o scanner conecta com o app na tela (ADR 0028). Lê em rodadas curtas (modo 01 da allowlist) e entrega cada rodada à central de
 * alertas, que decide o que vira notificação. Nunca inventa dado: sem scanner pronto, para.
 *
 * Divide o scanner com o resto do app: espera enquanto o Ao vivo, uma verificação, apagar
 * códigos, consumo ou desempenho estão lendo; o diário de viagens espera a rodada dele.
 */
export const ROUND_GAP_MS = 4_000;
export const BUSY_GAP_MS = 2_000;
/** Sem nenhuma leitura válida por este tempo, o carro provavelmente foi desligado. */
export const NO_DATA_STOP_MS = 90_000;
/**
 * Ignição ligada com o motor parado por este tempo: para sozinho. Continuar perguntando mantém a
 * central acordada só com a bateria do carro (ADR 0024).
 */
export const ENGINE_OFF_STOP_MS = 10 * 60_000;
/** De quanto em quanto tempo atualizar o texto da notificação fixa. */
export const NOTIFICATION_UPDATE_MS = 60_000;

export type MonitorEnd =
  | 'USER'
  | 'NOTIFICATION'
  | 'APP_CLOSED'
  | 'DISCONNECTED'
  | 'NO_DATA'
  | 'ENGINE_OFF'
  | 'START_FAILED';

export type MonitorState =
  | { status: 'OFF'; lastEnd: MonitorEnd | null }
  | {
      status: 'RUNNING';
      startedAt: number;
      lastSampleAt: number | null;
      samples: number;
      origin: DataOrigin;
      /** false: build sem o serviço nativo; só lê com o app na tela. */
      background: boolean;
      /** Última velocidade válida acima de 3 km/h: a tela não mostra nada além do estado. */
      moving: boolean;
      /** O scanner caiu com o carro em uso: tentando conectar de novo (ADR 0028). */
      reconnecting?: true;
    };

export type StartOutcome = 'STARTED' | 'NOT_CONNECTED' | 'ALREADY_RUNNING' | 'START_FAILED';

export interface MonitorDeps {
  now: () => number;
  wait: (ms: number) => Promise<void>;
  native: () => MonitorNativeModule | null;
  /** Rodada lida: vai para a central de alertas. */
  ingest: (outcome: WatchOutcome, origin: DataOrigin) => void;
  /** Aviso de que o monitoramento parou sozinho (scanner caiu, carro desligou). */
  notifyEnded: (end: MonitorEnd, origin: DataOrigin) => void;
  /** Uma tentativa de voltar ao mesmo scanner; ausente: a queda encerra na hora. */
  reconnect?: (service: ObdService) => Promise<boolean>;
  /** Texto da notificação fixa quando há viagem sendo gravada (null: o texto padrão). */
  driveText?: () => string | null;
  carName: () => string;
  clockText: (at: number) => string;
  texts: {
    title: string;
    titleDemo: string;
    text: (car: string) => string;
    textAt: (car: string, time: string) => string;
    stop: string;
    channel: string;
    reconnecting?: string;
  };
}

/** Esperas antes de cada tentativa de reconectar. Depois disso, encerra e avisa. */
export const RECONNECT_DELAYS_MS = [5_000, 20_000, 60_000] as const;

let state: MonitorState = { status: 'OFF', lastEnd: null };
const listeners = new Set<() => void>();
let run: { stop: (end: MonitorEnd) => void; done: Promise<void> } | null = null;
/** Promessa da sessão em curso, criada antes de chamar o nativo (a tarefa headless começa lá). */
let session: Promise<void> | null = null;

function set(next: MonitorState) {
  state = next;
  for (const l of listeners) l();
}

export function getMonitorState(): MonitorState {
  return state;
}

export function subscribeMonitor(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useMonitorState(): MonitorState {
  return useSyncExternalStore(subscribeMonitor, getMonitorState, getMonitorState);
}

const OWNER = 'monitor';

function busy(service: ObdService): boolean {
  const s = service.getState();
  return (
    s.live.status === 'RUNNING' ||
    s.diagnostic.status === 'RUNNING' ||
    s.clear.status === 'RUNNING' ||
    scannerClaimed(OWNER)
  );
}

/** A sessão encerrou sozinha: carro desligado tem aviso próprio, o resto é queda. */
function endOf(service: ObdService): MonitorEnd {
  const { connection } = service.getState();
  return connection.step === 'ERROR' && connection.code === 'VEHICLE_OFF'
    ? 'NO_DATA'
    : 'DISCONNECTED';
}

function hasValidReading(o: WatchOutcome): boolean {
  return Object.values(o.snapshot.readings).some((r) => r?.status === 'OK') || o.mil !== null;
}

const NATIVE_END: Record<NativeStopReason, MonitorEnd> = {
  notification: 'NOTIFICATION',
  task_removed: 'APP_CLOSED',
  start_failed: 'START_FAILED',
};

/** Começa a monitorar. Chamar só a partir de um toque na tela (o Android exige app visível). */
export async function startMonitoring(
  service: ObdService,
  deps: MonitorDeps,
  /** Começou sozinho: desligar o carro ou estacionar é o fim normal e não gera aviso. */
  auto = false,
): Promise<StartOutcome> {
  if (state.status === 'RUNNING') return 'ALREADY_RUNNING';
  const view = service.getState();
  if (view.connection.step !== 'READY' || view.mode === 'UNAVAILABLE' || view.purchaseInspection)
    return 'NOT_CONNECTED';
  const origin = view.origin;
  const native = deps.native();
  let background = false;
  let finishSession: () => void = () => undefined;
  session = new Promise<void>((resolve) => {
    finishSession = resolve;
  });
  if (native) {
    setBackgroundTimers(true);
    try {
      await native.start(
        origin === 'REAL' ? deps.texts.title : deps.texts.titleDemo,
        deps.texts.text(origin === 'REAL' ? deps.carName() : ''),
        deps.texts.stop,
        deps.texts.channel,
      );
      background = true;
    } catch {
      setBackgroundTimers(false);
      set({ status: 'OFF', lastEnd: 'START_FAILED' });
      finishSession();
      session = null;
      return 'START_FAILED';
    }
  }
  const startedAt = deps.now();
  set({
    status: 'RUNNING',
    startedAt,
    lastSampleAt: null,
    samples: 0,
    origin,
    background,
    moving: false,
  });

  let running = true;
  let end: MonitorEnd = 'USER';
  const stop = (why: MonitorEnd) => {
    if (!running) return;
    running = false;
    end = why;
  };
  const sub = native?.addListener('onStop', (e) => stop(NATIVE_END[e.reason] ?? 'NOTIFICATION'));

  /** Rotação ou velocidade na última leitura válida: o carro estava em uso. */
  let inUse = false;
  let wasMoving = false;

  /**
   * A conexão Bluetooth caiu com o carro em uso: tenta voltar. As paradas da proteção (carro
   * desligado, falha no barramento, ADR 0024) não são retomadas.
   */
  const recover = async (): Promise<boolean> => {
    const { reconnect } = deps;
    if (!reconnect || !inUse) return false;
    const dropped = () => {
      const { connection } = service.getState();
      return connection.step === 'ERROR' && connection.code === 'CONNECTION_LOST';
    };
    if (!dropped()) return false;
    const cur = getMonitorState();
    if (cur.status === 'RUNNING') set({ ...cur, reconnecting: true });
    if (background && deps.texts.reconnecting)
      void native?.update(deps.texts.reconnecting).catch(() => undefined);
    let back = false;
    for (const delay of RECONNECT_DELAYS_MS) {
      // Em passos curtos, para "Parar" responder logo.
      for (let left = delay; left > 0 && running; left -= BUSY_GAP_MS)
        await deps.wait(Math.min(left, BUSY_GAP_MS));
      if (!running) break;
      const { step } = service.getState().connection;
      if (step === 'READY') back = true;
      // A pessoa desconectou ou está conectando pela tela: não atrapalha.
      else if (step === 'IDLE') break;
      else if (step === 'ERROR') back = await reconnect(service).catch(() => false);
      if (back || service.getState().connection.step === 'IDLE') break;
    }
    const after = getMonitorState();
    if (after.status === 'RUNNING') {
      const { reconnecting: _r, ...rest } = after;
      set(rest);
    }
    return back && running;
  };

  const loop = async () => {
    let slot = 0;
    let lastValid = startedAt;
    let lastNotified = startedAt;
    let engineOffSince: number | null = null;
    while (running) {
      const s = service.getState();
      if (s.connection.step !== 'READY') {
        const end = endOf(service);
        if (await recover()) {
          lastValid = deps.now();
          engineOffSince = null;
          lastNotified = 0;
          continue;
        }
        stop(end);
        break;
      }
      if (s.purchaseInspection) {
        // Pré-compra (ADR 0020): o carro no scanner não é o da Garagem. Para sem aviso.
        stop('USER');
        break;
      }
      if (busy(service)) {
        // Outra leitura está usando o scanner (ex.: Ao vivo, que já alimenta a central).
        lastValid = Math.max(lastValid, deps.now() - NO_DATA_STOP_MS / 2);
        engineOffSince = null;
        await deps.wait(BUSY_GAP_MS);
        continue;
      }
      claimScanner(OWNER);
      let out: WatchOutcome | null;
      try {
        out = await service.readWatchRound(slot++);
      } finally {
        releaseScanner(OWNER);
      }
      if (!running) break;
      const now = deps.now();
      // Queda da conexão: a próxima volta vê o estado e decide.
      if (out?.stop === 'CONNECTION_LOST') continue;
      // Outra leitura entrou na frente: não quer dizer que o carro parou de responder.
      if (!out) lastValid = Math.max(lastValid, now - NO_DATA_STOP_MS / 2);
      if (out && out.stop === null) {
        deps.ingest(out, origin);
        if (hasValidReading(out)) {
          lastValid = now;
          const speed = out.snapshot.readings.VEHICLE_SPEED;
          const rpm = out.snapshot.readings.ENGINE_RPM;
          if (speed?.status === 'OK') wasMoving = speed.value > 3;
          if (rpm?.status === 'OK' || speed?.status === 'OK')
            inUse = wasMoving || (rpm?.status === 'OK' && rpm.value > 0);
          // Rotação sem resposta não prova motor desligado nem ligado: não muda a contagem.
          if (rpm?.status === 'OK')
            engineOffSince =
              rpm.value === 0 && !(speed?.status === 'OK' && speed.value > 0)
                ? (engineOffSince ?? now)
                : null;
          const cur = getMonitorState();
          if (cur.status === 'RUNNING')
            set({
              ...cur,
              lastSampleAt: now,
              samples: cur.samples + 1,
              moving: speed?.status === 'OK' ? speed.value > 3 : cur.moving,
            });
        }
      }
      if (now - lastValid >= NO_DATA_STOP_MS) {
        stop('NO_DATA');
        break;
      }
      if (engineOffSince !== null && now - engineOffSince >= ENGINE_OFF_STOP_MS) {
        stop('ENGINE_OFF');
        break;
      }
      if (background && now - lastNotified >= NOTIFICATION_UPDATE_MS) {
        lastNotified = now;
        const car = origin === 'REAL' ? deps.carName() : '';
        const text = deps.driveText?.() ?? deps.texts.textAt(car, deps.clockText(now));
        void native?.update(text).catch(() => undefined);
      }
      await deps.wait(ROUND_GAP_MS);
    }
  };

  const done = loop()
    .catch(() => {
      stop('DISCONNECTED');
    })
    .finally(() => {
      sub?.remove();
      setBackgroundTimers(false);
      if (end !== 'NOTIFICATION' && end !== 'APP_CLOSED' && end !== 'START_FAILED')
        void native?.stop().catch(() => undefined);
      set({ status: 'OFF', lastEnd: end });
      // Ligado sozinho, só interessa saber que a leitura parou no meio do caminho.
      const worth = !auto || (end === 'DISCONNECTED' && wasMoving);
      if (worth && end !== 'USER' && end !== 'NOTIFICATION' && end !== 'APP_CLOSED')
        deps.notifyEnded(end, origin);
      run = null;
      session = null;
      finishSession();
    });
  run = { stop, done };
  return 'STARTED';
}

/** Outra proteção encerrou a conexão por motor desligado: o monitoramento termina pelo mesmo motivo. */
export function endMonitoringEngineOff(): void {
  run?.stop('ENGINE_OFF');
}

/** Para a pedido da pessoa (botão na tela). */
export async function stopMonitoring(): Promise<void> {
  const r = run;
  if (!r) return;
  r.stop('USER');
  await r.done;
}

/**
 * Tarefa "headless" do React Native (registrada em index.js): enquanto ela não termina, os
 * temporizadores do JavaScript seguem rodando com o app fora da tela.
 */
export function monitorHeadlessTask(): Promise<void> {
  return session ?? Promise.resolve();
}

/** Para testes. */
export function resetMonitorForTests(): void {
  run?.stop('USER');
  run = null;
  session = null;
  setBackgroundTimers(false);
  state = { status: 'OFF', lastEnd: null };
}
