import type {
  ConnectionErrorCode,
  ConnectionState,
  DataOrigin,
  DiagnosticProgress,
  DiagnosticResult,
} from '@carcheck/obd-core';

export type DiagnosticRunState =
  | { status: 'IDLE' }
  | { status: 'RUNNING'; progress: DiagnosticProgress }
  | { status: 'DONE'; result: DiagnosticResult }
  /** Falhou no meio: `result` traz o que chegou a ser lido (execução FAILED), se houver. */
  | { status: 'FAILED'; code: ConnectionErrorCode; result: DiagnosticResult | null };

/**
 * DEMO: dados fictícios (só em build de desenvolvimento).
 * UNAVAILABLE: build sem transporte de scanner; nunca produz resultado.
 * LIVE (M3): scanner real.
 */
export type ObdServiceMode = 'DEMO' | 'UNAVAILABLE' | 'LIVE';

export interface ObdViewState {
  mode: ObdServiceMode;
  /** Origem dos dados deste serviço (ADR 0005). A UI mostra a faixa de simulação a partir daqui. */
  origin: DataOrigin;
  connection: ConnectionState;
  diagnostic: DiagnosticRunState;
  lastResult: DiagnosticResult | null;
}

/**
 * Porta que a interface usa para falar com o scanner. As telas não sabem nada de
 * comandos AT/OBD. No M1 a implementação é a demonstração; no M2 vira a sessão real
 * do obd-core sobre o simulador; no M3, sobre o Bluetooth.
 */
export interface ObdService {
  getState(): ObdViewState;
  subscribe(listener: () => void): () => void;
  startScan(): void;
  connect(deviceId: string): void;
  runDiagnostic(): void;
  cancel(): void;
  disconnect(): void;
  dispose(): void;
}
