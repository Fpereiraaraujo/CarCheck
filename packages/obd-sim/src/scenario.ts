import type {
  Completeness,
  ConnectionErrorCode,
  DeviceCandidate,
  ExecutionStatus,
  ProtocolFamily,
  Severity,
} from '@carcheck/obd-core';

/** Valor fixo em unidade de engenharia, ou curva em função do tempo (ms desde a conexão). */
export type SimValue = number | ((tMs: number) => number);

export interface SimEcu {
  /** Endereço de resposta: '7E8' (motor), '7E9' (câmbio), '18DAF110', ou '10' no legado. */
  address: string;
  /** PIDs do modo 01 que a central declara suportar (sem contar 00/20/40, derivados daqui). */
  supportedPids: number[];
  values: Partial<Record<number, SimValue>>;
  milOn?: boolean;
  /**
   * Bytes B, C e D do PID 01 (monitores de prontidão). Padrão: gasolina com catalisador,
   * EVAP, sonda, aquecedor da sonda e EGR suportados e todos concluídos ([0x07, 0xe5, 0x00]).
   */
  readiness?: [number, number, number];
  dtcs: {
    stored: string[];
    pending: string[];
    /** 'NEGATIVE' = responde 7F 0A 11; 'NO_DATA' = não responde ao modo 0A. */
    permanent: string[] | 'NEGATIVE' | 'NO_DATA';
  };
  /** PIDs que, mesmo declarados, recebem resposta negativa 7F 01 12. */
  negativePids?: number[];
  /**
   * Resposta ao modo 04 (ADR 0011). Padrão 'POSITIVE': responde 44 e apaga códigos guardados e
   * pendentes, apaga a luz, zera 0x21/0x31/0x4E e deixa os monitores incompletos. Os
   * permanentes continuam. 'NEGATIVE_22' = 7F 04 22; 'NO_DATA' = não responde.
   */
  clearReply?: 'POSITIVE' | 'NEGATIVE_22' | 'NO_DATA';
  /**
   * Foto da falha (modo 02, quadro 00, ADR 0013). Sem isto, a central não responde ao 02;
   * `null` = responde "sem foto" (0000). `values` por PID em unidade de engenharia. Some com o 04.
   */
  freezeFrame?: { dtc: string; values: Partial<Record<number, number>> } | null;
  /** Autotestes (modo 06, formato CAN, ADR 0013), em valores brutos. Sem isto, não responde. */
  monitorTests?: {
    mid: number;
    tid: number;
    uasid: number;
    value: number;
    min: number;
    max: number;
  }[];
}

export type SimFault =
  | { kind: 'NO_DATA' }
  | { kind: 'CAN_ERROR' }
  | { kind: 'QUESTION' }
  /** Linhas brutas no lugar da resposta (para respostas malformadas). */
  | { kind: 'RAW'; lines: string[] }
  /** Nada responde. */
  | { kind: 'SILENT' }
  /** Responde, mas depois do prazo do comando. */
  | { kind: 'LATE'; delayMs: number }
  /** Entrega parte da resposta e derruba o link. */
  | { kind: 'DISCONNECT' };

export interface SimScenario {
  id: string;
  label: string;
  description: string;
  scan?: { error?: ConnectionErrorCode; devices?: DeviceCandidate[] };
  adapter: {
    identity: string;
    /** Não responde a nada (adaptador mudo). */
    silent?: boolean;
    understandsHeaders: boolean;
    understandsRv: boolean;
    understandsDp: boolean;
    voltage: number;
    /**
     * Tensões do ATRV na ordem, uma por pedido (a última se repete). Sem isto, sempre `voltage`.
     * Serve para simular o teste de bateria: repouso, queda na partida e carga com motor ligado.
     */
    voltageSequence?: number[];
  };
  vehicle:
    | {
        reachable: true;
        family: ProtocolFamily;
        description: string;
        ecus: SimEcu[];
        /** A pessoa desliga o carro tantos ms depois de conectar: as centrais param de responder. */
        offAfterMs?: number;
        /**
         * Módulos de montadora (ADR 0012): respondem só com o cabeçalho trocado (ATSH) e só à
         * leitura de códigos, em UDS (19 02 FF) ou KWP (18 00 FF 00). Até 1 código por módulo.
         */
        modules?: {
          request: string;
          response: string;
          protocol: 'UDS' | 'KWP';
          dtcs: string[];
          /** ADR 0018: defeito presente; o código volta logo depois de apagar. */
          faultPresent?: boolean;
          clearReply?: 'POSITIVE' | 'NEGATIVE_22';
        }[];
        /** Módulos na linha K (ISO 14230), por endereço físico KWP ('58' airbag, '28' ABS). */
        kline?: { address: string; dtcs: string[]; faultPresent?: boolean }[];
      }
    | { reachable: false; reply: 'UNABLE TO CONNECT' | 'NO DATA' };
  /** Falhas por comando exato (ex.: '07'). `times` limita quantas vezes acontece. */
  faults?: { command: string; fault: SimFault; times?: number }[];
  transport?: {
    /** Tamanho mínimo e máximo de cada pedaço entregue, em bytes. */
    chunk?: [number, number];
    latencyMs?: number;
    chunkDelayMs?: number;
    /** Demora extra do primeiro pedido à central ("SEARCHING..."). */
    searchingMs?: number;
    seed?: number;
  };
  /** Resultado esperado: usado pelos testes de integração. */
  expected: {
    connection: 'READY' | ConnectionErrorCode;
    severity?: Severity;
    completeness?: Completeness;
    execution?: ExecutionStatus;
    /** O teste cancela ao começar esta consulta (1 = primeira). */
    cancelAtQuery?: number;
    /** Após o diagnóstico, a conexão termina em erro com este código. */
    diagnosticError?: ConnectionErrorCode;
  };
}

export const DEFAULT_DEVICES: DeviceCandidate[] = [
  { id: 'sim-obdii', name: 'OBDII (simulado)' },
  { id: 'sim-fone', name: 'Fone de ouvido (simulado)' },
];
