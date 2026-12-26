import type {
  AdapterProfile,
  ExpandedOutcome,
  ExpandedPidId,
  ClearOutcome,
  ConnectionErrorCode,
  ConnectionState,
  DataOrigin,
  DiagnosticProgress,
  DiagnosticResult,
  LiveExtraRequest,
  LiveSnapshot,
  ProbeOutcome,
  KLineProbeOutcome,
  FreezeFrameOutcome,
  MonitorTestsOutcome,
  TripSampleOutcome,
  Trace,
  VoltageOutcome,
  WatchOutcome,
} from '@carcheck/obd-core';

/**
 * Dados ao vivo. Seguem lendo com o carro andando (ADR 0025); se ele anda, sai da velocidade
 * lida (`liveMotion`). `movingAt`: o Ao vivo foi fechado com o carro andando, e quando.
 */
export type LiveState =
  | { status: 'IDLE'; movingAt?: number }
  | { status: 'RUNNING'; snapshot: LiveSnapshot | null }
  | { status: 'FAILED'; code: ConnectionErrorCode };

export type DiagnosticRunState =
  | { status: 'IDLE' }
  | { status: 'RUNNING'; progress: DiagnosticProgress }
  | { status: 'DONE'; result: DiagnosticResult }
  /** Falhou no meio: `result` traz o que chegou a ser lido (execução FAILED), se houver. */
  | { status: 'FAILED'; code: ConnectionErrorCode; result: DiagnosticResult | null };

/** Apagar os códigos do motor (modo 04, ADR 0011). */
export type ClearRunState =
  { status: 'IDLE' } | { status: 'RUNNING' } | { status: 'DONE'; outcome: ClearOutcome };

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
  /**
   * `lastResult` foi lido nesta conexão e nada foi apagado depois. Apagar códigos exige isto (ADR
   * 0011): depois de reconectar, o scanner pode estar em outro carro.
   */
  checkedNow?: boolean;
  live: LiveState;
  clear: ClearRunState;
  /** O que o adaptador informou na última conexão (versão, tensão, cabeçalhos). */
  adapter: AdapterProfile | null;
  /** Escopo de terceiros, mantido até a desconexão física. */
  purchaseInspection?: { requestAt: number; candidateId: string } | null;
  purchaseReadingFreezeFrame?: boolean;
}

export interface ConnectionActivity {
  /** Último sinal de motor girando, carro andando ou pedido da pessoa; no mínimo, a conexão. */
  at: number;
  /** O motor girou ou o carro andou em alguma leitura desta conexão. */
  engineSeen: boolean;
}

/**
 * Porta que a interface usa para falar com o scanner. As telas não sabem nada de
 * comandos AT/OBD. No M1 a implementação é a demonstração; no M2 vira a sessão real
 * do obd-core sobre o simulador; no M3, sobre o Bluetooth.
 */
export interface ObdService {
  getState(): ObdViewState;
  /** Uso da conexão atual, para não deixar o scanner aberto com o motor desligado (ADR 0026). */
  activity(): ConnectionActivity;
  subscribe(listener: () => void): () => void;
  startScan(): void;
  connect(deviceId: string): void;
  beginPurchaseInspection(requestAt: number, candidateId: string): boolean;
  runDiagnostic(purchaseRequestAt?: number, purchaseCandidateId?: string): void;
  /** Começa a ler dados ao vivo em ciclo, até `stopLive` ou o carro andar. */
  startLive(): void;
  stopLive(): void;
  /**
   * Sensores extras (ADR 0010) que a tela mostra agora. Só eles entram no rodízio, e só se o
   * carro informar suporte.
   */
  setLiveExtras(requests: readonly LiveExtraRequest[]): void;
  /** Extras que pararam de responder e saíram do rodízio até a próxima conexão. */
  droppedLiveExtras(): readonly LiveExtraRequest[];
  /**
   * Apaga os códigos do motor (modo 04, ADR 0011). O núcleo confere motor desligado e carro
   * parado antes; a tela pede as confirmações da pessoa antes de chamar.
   */
  clearTroubleCodes(): void;
  /**
   * Uma leitura da tensão no conector (teste de bateria). Null se não estiver pronto ou se
   * outra leitura estiver em curso.
   */
  readVoltage(): Promise<VoltageOutcome | null>;
  /**
   * Descoberta de ABS, airbag e câmbio (ADR 0012, proposta): só leitura de códigos, para a
   * gravação do teste no carro. Null se não estiver pronto ou ocupado.
   */
  probeModules(): Promise<ProbeOutcome | null>;
  /** Procura airbag e ABS na linha K (ISO 14230), só leitura. */
  probeKLine(): Promise<KLineProbeOutcome | null>;
  /** Foto da falha (modo 02, ADR 0013). Null se não estiver pronto ou ocupado. */
  readFreezeFrame(): Promise<FreezeFrameOutcome | null>;
  /** Testes da central (modo 06, ADR 0013), só com o carro parado. */
  readMonitorTests(): Promise<MonitorTestsOutcome | null>;
  /** Um parâmetro expandido, com o carro parado. No scanner real, só no carro liberado (ADR 0104). */
  readExpanded?(id: ExpandedPidId): Promise<ExpandedOutcome | null>;
  /** Uma rodada de leituras do consumo, com o carro andando (ADR 0016). */
  readTripSample(): Promise<TripSampleOutcome | null>;
  /** Só a velocidade, o mais rápido possível (medidor de desempenho, ADR 0017). */
  readSpeedSample(): Promise<TripSampleOutcome | null>;
  /**
   * Uma rodada do monitoramento em segundo plano (ADR 0019): velocidade, rotação e uma leitura
   * lenta em rodízio (`slot`), sem parar com o carro andando. Null se não estiver pronto ou
   * ocupado. Não para o Ao vivo: quem chama só pede quando ele não está lendo.
   */
  readWatchRound(slot: number): Promise<WatchOutcome | null>;
  /** Volta o estado de apagar para IDLE (ao sair da tela). */
  resetClear(): void;
  cancel(): void;
  disconnect(): void;
  dispose(): void;
  /**
   * Gravação da conversa com o scanner desde a última conexão (null se não houver). Só
   * comandos da allowlist e respostas; o endereço Bluetooth vira "scanner".
   */
  exportConversation(): Trace | null;
}
