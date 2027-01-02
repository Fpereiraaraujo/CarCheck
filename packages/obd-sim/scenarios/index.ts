import type { SimEcu, SimScenario } from '../src/scenario';

/**
 * Cenários do simulador (plano técnico, seção 10.2). Veículos e valores fictícios;
 * nenhum dado vem de carro real ou de outro projeto.
 */

const ADAPTER: SimScenario['adapter'] = {
  identity: 'ELM327 v1.5',
  understandsHeaders: true,
  understandsRv: true,
  understandsDp: true,
  voltage: 14.1,
};

/** Motor desligado, só a ignição ligada: a bateria não está carregando. */
const ADAPTER_ENGINE_OFF: SimScenario['adapter'] = { ...ADAPTER, voltage: 12.4 };

const CAN = { reachable: true, family: 'CAN11', description: 'ISO 15765-4 (CAN 11/500)' } as const;

/** 0x21/0x31/0x4E (ADR 0009): nenhum km com a luz acesa; códigos apagados há muito tempo. */
const ENGINE_VALUES: SimEcu['values'] = {
  0x04: 20,
  0x05: 92,
  0x0c: 850,
  0x0d: 0,
  0x11: 15,
  0x21: 0,
  0x31: 12400,
  0x42: 14.1,
  0x4e: 21000,
  // ADR 0010: sensores extras do Ao vivo (sem MAF: como o Cerato 1.6, só MAP).
  0x06: 1.6,
  0x07: -3.1,
  0x0b: 35,
  0x0e: 10,
  0x0f: 30,
  0x33: 94,
  // ADR 0014: nível de combustível.
  0x2f: 62,
};

/** Central do motor de referência: 850 rpm, 92 °C, parado, 14,1 V. */
function engine(overrides: Partial<SimEcu> = {}): SimEcu {
  return {
    address: '7E8',
    supportedPids: [
      0x01, 0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x11, 0x21, 0x2f, 0x31, 0x33,
      0x42, 0x4e,
    ],
    values: ENGINE_VALUES,
    dtcs: { stored: [], pending: [], permanent: [] },
    ...overrides,
  };
}

const TIMING = { latencyMs: 60, chunkDelayMs: 2, searchingMs: 800 };

/** Autotestes do modo 06 (ADR 0013): catalisador ok, sonda ok, falha de ignição no cilindro 1. */
const MISFIRE_TESTS = [
  { mid: 0x01, tid: 0x01, uasid: 0x0a, value: 3600, min: 0, max: 7377 },
  { mid: 0x21, tid: 0x80, uasid: 0x01, value: 40, min: 0, max: 100 },
  { mid: 0xa2, tid: 0x0b, uasid: 0x24, value: 42, min: 0, max: 30 },
  { mid: 0xa3, tid: 0x0b, uasid: 0x24, value: 0, min: 0, max: 30 },
];

/**
 * Velocidade de uma volta de 150 s para o diário e o desempenho (ADR 0017): parado, 0 a 105
 * em 11 s, cruzeiro, frenagem forte, retomada de 60 a 100 em 6 s, cruzeiro, parada suave e
 * marcha lenta longa. Fictício, só para a demonstração.
 */
export function demoDriveSpeed(tMs: number): number {
  const t = (tMs / 1000) % 150;
  if (t < 8) return 0;
  if (t < 19) return ((t - 8) / 11) * 105;
  if (t < 40) return 105;
  if (t < 44) return 105 - ((t - 40) / 4) * 45; // 11,25 km/h por segundo
  if (t < 50) return 60 + ((t - 44) / 6) * 40;
  if (t < 90) return 100;
  if (t < 100) return 100 - (t - 90) * 10;
  return 0;
}

const demoDriveRpm = (tMs: number) => {
  const v = demoDriveSpeed(tMs);
  return v === 0 ? 800 : Math.min(4300, 1300 + v * 28);
};

export const SCENARIOS: SimScenario[] = [
  {
    id: 'diagnostico-expandido',
    label: 'Laboratório OBD2 expandido',
    description:
      'Central completamente fictícia para testar individualmente os 17 decodificadores; não representa um veículo comercial.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          supportedPids: [
            ...engine().supportedPids,
            0x5c,
            0x0a,
            0x22,
            0x23,
            0x14,
            0x15,
            0x24,
            0x25,
            0x34,
            0x35,
            0x3c,
            0x3d,
            0x3e,
            0x3f,
            0x52,
            0x5b,
            0x5e,
          ],
          values: {
            ...ENGINE_VALUES,
            0x5c: 88,
            0x0a: 300,
            0x22: 316,
            0x23: 12500,
            0x14: 0.45,
            0x15: 0.7,
            0x24: 1.01,
            0x25: 0.99,
            0x34: 1.02,
            0x35: 1,
            0x3c: 420,
            0x3d: 430,
            0x3e: 390,
            0x3f: 400,
            0x52: 25,
            0x5b: 86,
            0x5e: 1.25,
          },
          monitorTests: MISFIRE_TESTS,
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'sem-falhas',
    label: 'Sem falhas',
    description: 'Caminho feliz: 850 rpm, 92 °C, 0 km/h, ATRV 14,1 V.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'falha-combustao',
    label: 'Falha de combustão (P0301)',
    description: 'Modo 03 com P0301 e luz de injeção acesa.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          milOn: true,
          dtcs: { stored: ['P0301'], pending: [], permanent: [] },
          values: { ...ENGINE_VALUES, 0x21: 230 }, // rodou 230 km com a luz acesa (ADR 0009)
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'apagar-codigos',
    label: 'Ignição ligada, motor desligado (P0301)',
    description:
      'Motor desligado (0 rpm, 0 km/h) com P0301 guardado e P0171 pendente: dá para testar o apagar códigos (ADR 0011).',
    adapter: ADAPTER_ENGINE_OFF,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          milOn: true,
          dtcs: { stored: ['P0301'], pending: ['P0171'], permanent: [] },
          values: { ...ENGINE_VALUES, 0x0c: 0, 0x21: 45, 0x04: 0 },
          // ADR 0013: foto do momento da falha e autotestes (falha de ignição no cilindro 1).
          freezeFrame: {
            dtc: 'P0301',
            values: {
              0x04: 62,
              0x05: 88,
              0x06: 3.1,
              0x07: 6.3,
              0x0b: 55,
              0x0c: 2350,
              0x0d: 64,
              0x0f: 31,
              0x11: 30,
            },
          },
          monitorTests: MISFIRE_TESTS,
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'catalisador-limite',
    label: 'Catalisador fora do limite, sem código',
    description:
      'Nenhum código guardado, mas o autoteste do catalisador (modo 06) passou do limite da central: aparece antes de acender a luz (ADR 0013).',
    adapter: ADAPTER_ENGINE_OFF,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          values: { ...ENGINE_VALUES, 0x0c: 0, 0x0d: 0 },
          freezeFrame: null,
          monitorTests: [
            { mid: 0x01, tid: 0x01, uasid: 0x0a, value: 3600, min: 0, max: 7377 },
            { mid: 0x21, tid: 0x80, uasid: 0x01, value: 112, min: 0, max: 100 },
            { mid: 0x22, tid: 0x80, uasid: 0x01, value: 40, min: 0, max: 100 },
          ],
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'bateria-partida',
    label: 'Teste de bateria e partida',
    description:
      'ATRV em sequência: 12,5 V em repouso, cai a 9,8 V na partida e sobe para 14,2 V com o motor ligado.',
    adapter: {
      ...ADAPTER,
      voltage: 12.5,
      voltageSequence: [
        12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.4, 10.6, 9.8, 10.1, 11.9, 13.6, 14.1, 14.2,
      ],
    },
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'modulos-kia',
    label: 'Kia com airbag e ABS (descoberta)',
    description:
      'Motor sem falhas; airbag (7D2→7DA, KWP) com B0001 e ABS (7D1→7D9, UDS) sem códigos. Câmbio não responde.',
    adapter: ADAPTER_ENGINE_OFF,
    vehicle: {
      ...CAN,
      ecus: [engine({ values: { ...ENGINE_VALUES, 0x0c: 0 } })],
      modules: [
        { request: '7D1', response: '7D9', protocol: 'UDS', dtcs: [] },
        { request: '7D2', response: '7DA', protocol: 'KWP', dtcs: ['B0001'] },
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'modulos-kia-linha-k',
    label: 'Kia com airbag na linha K (B1620)',
    description:
      'Câmbio no CAN; airbag e ABS só na linha K (ISO 14230), como em Kia/Hyundai mais antigos. Airbag com B1620.',
    adapter: ADAPTER_ENGINE_OFF,
    vehicle: {
      ...CAN,
      ecus: [engine({ values: { ...ENGINE_VALUES, 0x0c: 0 } })],
      modules: [{ request: '7E1', response: '7E9', protocol: 'UDS', dtcs: [] }],
      kline: [{ address: '58', dtcs: ['B1620'] }],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'codigos-apagados',
    label: 'Códigos apagados há pouco',
    description:
      'Sem códigos e luz apagada, mas 5 monitores de prontidão incompletos e só 18 km desde a limpeza dos códigos.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          readiness: [0x07, 0xe5, 0xe5],
          // Apagados há 18 km e 34 minutos de motor ligado (ADR 0009).
          values: { ...ENGINE_VALUES, 0x31: 18, 0x4e: 34 },
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'multiplos-codigos',
    label: 'Vários códigos',
    description: 'P0300, P0171 e P0420 no modo 03 (resposta CAN em vários quadros).',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          milOn: true,
          dtcs: { stored: ['P0300', 'P0171', 'P0420'], pending: [], permanent: [] },
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'pendente',
    label: 'Falha pendente (P0133)',
    description: 'P0133 só no modo 07.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [engine({ dtcs: { stored: [], pending: ['P0133'], permanent: [] } })],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'permanente',
    label: 'Falha permanente (P0420)',
    description: 'P0420 nos modos 03 e 0A.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({ milOn: true, dtcs: { stored: ['P0420'], pending: [], permanent: ['P0420'] } }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'sem-modo-0a',
    label: 'Carro sem falhas permanentes (modo 0A)',
    description:
      'O modo 0A recebe resposta negativa 7F 0A 11: limitação registrada, leitura completa.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [engine({ dtcs: { stored: [], pending: [], permanent: 'NEGATIVE' } })],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'combustivel-baixo',
    label: 'Combustível baixo (12%)',
    description: 'Tanque com 12% (ADR 0014), para o alerta da central.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine({ values: { ...ENGINE_VALUES, 0x2f: 12 } })] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'superaquecimento',
    label: 'Temperatura subindo (até 116 °C)',
    description: 'Líquido de arrefecimento sobe de 95 °C a 116 °C, para o alerta de temperatura.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [engine({ values: { ...ENGINE_VALUES, 0x05: (t) => Math.min(116, 95 + t / 1000) } })],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'sensores-variaveis',
    label: 'Sensores variando',
    description: 'Temperatura, rotação e tensão mudam com o tempo.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          values: {
            0x04: 20,
            0x05: (t) => Math.min(92, 40 + t / 200),
            0x0c: (t) => 800 + 100 * Math.sin(t / 500),
            0x0d: 0,
            0x11: 15,
            0x42: (t) => 13.8 + 0.4 * Math.sin(t / 700),
            0x06: (t) => 2 * Math.sin(t / 900),
            0x07: -3.1,
            0x0b: (t) => 34 + 3 * Math.sin(t / 600),
            0x0e: (t) => 10 + 2 * Math.sin(t / 800),
            0x0f: (t) => Math.min(45, 28 + t / 2000),
            0x33: 94,
            0x2f: 62,
          },
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'viagem',
    label: 'Viagem (diário e desempenho)',
    description:
      'O carro anda em voltas de 150 s: arrancada, frenagem forte, retomada e marcha lenta.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({
          supportedPids: [
            0x01, 0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x2f, 0x33,
            0x42,
          ],
          values: {
            ...ENGINE_VALUES,
            0x05: 88,
            0x0c: demoDriveRpm,
            0x0d: demoDriveSpeed,
            0x10: (t) => 2.4 + demoDriveSpeed(t) * 0.12,
          },
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'sensores-indisponiveis',
    label: 'Sensores indisponíveis',
    description: 'PIDs 0x42 e 0x11 fora da tabela de suportados: leituras UNSUPPORTED, nunca zero.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine({ supportedPids: [0x01, 0x04, 0x05, 0x0c, 0x0d] })] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'duas-ecus',
    label: 'Motor e câmbio respondendo',
    description:
      'Duas centrais respondem ao mesmo pedido (cabeçalhos ligados): P0301 no motor, P0700 no câmbio.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [
        engine({ milOn: true, dtcs: { stored: ['P0301'], pending: [], permanent: [] } }),
        {
          address: '7E9',
          supportedPids: [0x01, 0x05],
          values: { 0x05: 80 },
          dtcs: { stored: ['P0700'], pending: [], permanent: [] },
        },
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'sem-velocidade',
    label: 'Velocidade indisponível',
    description:
      'A central não informa a velocidade (sem PID 0D): a verificação funciona, mas os dados ao vivo não começam.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine({ supportedPids: [0x01, 0x04, 0x05, 0x0c, 0x11, 0x42] })] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'legado-iso9141',
    label: 'Protocolo antigo (ISO 9141)',
    description:
      'Carro não CAN: códigos em grupos de 3 com preenchimento 0000; modo 0A sem resposta (não deixa a leitura incompleta).',
    adapter: ADAPTER,
    vehicle: {
      reachable: true,
      family: 'LEGACY',
      description: 'ISO 9141-2',
      ecus: [
        engine({
          address: '10',
          milOn: true,
          dtcs: { stored: ['P0171', 'P0420'], pending: [], permanent: 'NO_DATA' },
        }),
      ],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'codigo-e-parcial',
    label: 'Código encontrado + leitura parcial',
    description:
      'P0301 no modo 03 e o modo 07 sem resposta (NO DATA): atenção e leitura incompleta juntas.',
    adapter: ADAPTER,
    vehicle: {
      ...CAN,
      ecus: [engine({ milOn: true, dtcs: { stored: ['P0301'], pending: [], permanent: [] } })],
    },
    faults: [{ command: '07', fault: { kind: 'NO_DATA' } }],
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'PARTIAL',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'luz-sem-codigos',
    label: 'Luz acesa sem códigos',
    description: 'Luz de injeção acesa, modos 03 e 07 vazios.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine({ milOn: true })] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'adaptador-mudo',
    label: 'Scanner não responde',
    description: 'Nada responde ao ATZ nem ao ATI.',
    adapter: { ...ADAPTER, silent: true },
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: { connection: 'ADAPTER_NOT_RESPONDING' },
  },
  {
    id: 'ecu-sem-resposta',
    label: 'Carro não responde',
    description: 'Comandos AT ok; 0100 responde UNABLE TO CONNECT (ignição desligada).',
    adapter: ADAPTER,
    vehicle: { reachable: false, reply: 'UNABLE TO CONNECT' },
    transport: TIMING,
    expected: { connection: 'VEHICLE_NOT_RESPONDING' },
  },
  {
    id: 'carro-desliga',
    label: 'Carro desligado com o app aberto',
    description: 'A central para de responder 60 s depois de conectar; o scanner continua ligado.',
    adapter: ADAPTER_ENGINE_OFF,
    vehicle: {
      ...CAN,
      ecus: [engine({ values: { ...ENGINE_VALUES, 0x0c: 0 } })],
      offAfterMs: 60_000,
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'can-error',
    label: 'Erro no barramento',
    description: 'CAN ERROR intermitente no modo 07.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    faults: [{ command: '07', fault: { kind: 'CAN_ERROR' } }],
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'UNKNOWN',
      completeness: 'PARTIAL',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'fragmentado',
    label: 'Respostas em pedaços',
    description: 'Toda resposta chega em pedaços de 1 a 5 bytes: resultado igual ao sem-falhas.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    transport: { ...TIMING, chunk: [1, 5], seed: 42 },
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'malformado',
    label: 'Respostas malformadas',
    description: 'Hex ímpar, PID trocado e bytes faltando: leituras INVALID, modo 07 inválido.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    faults: [
      { command: '010C', fault: { kind: 'RAW', lines: ['7E8 04 41 0C 1A F'] } },
      { command: '0105', fault: { kind: 'RAW', lines: ['7E8 03 41 0D 00 00 00 00'] } },
      { command: '0104', fault: { kind: 'RAW', lines: ['7E8 02 41 04 00 00 00 00'] } },
      { command: '07', fault: { kind: 'RAW', lines: ['7E8 03 47 02 01 00 00 00'] } },
    ],
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'UNKNOWN',
      completeness: 'PARTIAL',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'timeout-e-atraso',
    label: 'Resposta atrasada',
    description:
      'A temperatura responde depois do prazo: TIMEOUT, sem contaminar a consulta seguinte.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    faults: [{ command: '0105', fault: { kind: 'LATE', delayMs: 1800 } }],
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'desconexao',
    label: 'Conexão cai durante a leitura',
    description: 'O link cai no meio da resposta do modo 03.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    faults: [{ command: '03', fault: { kind: 'DISCONNECT' } }],
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'UNKNOWN',
      completeness: 'INCONCLUSIVE',
      execution: 'FAILED',
      diagnosticError: 'CONNECTION_LOST',
    },
  },
  {
    id: 'cancelamento',
    label: 'Cancelamento no 3º comando',
    description: 'O usuário cancela ao começar a 3ª consulta.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'UNKNOWN',
      completeness: 'INCONCLUSIVE',
      execution: 'CANCELLED',
      cancelAtQuery: 3,
    },
  },
  {
    id: 'clone-limitado',
    label: 'Clone limitado',
    description:
      'ATH1, ATRV e ATDP respondem "?": a sessão segue sem cabeçalhos e registra as limitações.',
    adapter: {
      ...ADAPTER,
      identity: 'ELM327 v2.1',
      understandsHeaders: false,
      understandsRv: false,
      understandsDp: false,
    },
    vehicle: {
      ...CAN,
      ecus: [engine({ milOn: true, dtcs: { stored: ['P0301'], pending: [], permanent: [] } })],
    },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'ATTENTION',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'negativa',
    label: 'Resposta negativa',
    description: 'O PID 0x0D, mesmo declarado, recebe 7F 01 12: leitura UNSUPPORTED.',
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine({ negativePids: [0x0d] })] },
    transport: TIMING,
    expected: {
      connection: 'READY',
      severity: 'NO_CODES_DETECTED',
      completeness: 'COMPLETE',
      execution: 'COMPLETED',
    },
  },
  {
    id: 'bluetooth-desligado',
    label: 'Bluetooth desligado',
    description: 'A busca falha porque o Bluetooth está desligado.',
    scan: { error: 'BLUETOOTH_OFF' },
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: { connection: 'BLUETOOTH_OFF' },
  },
  {
    id: 'permissao-negada',
    label: 'Permissão negada',
    description: 'A busca falha porque a permissão de Bluetooth foi negada.',
    scan: { error: 'PERMISSION_DENIED' },
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: { connection: 'PERMISSION_DENIED' },
  },
  {
    id: 'sem-scanner',
    label: 'Scanner não encontrado',
    description: 'A busca não encontra nenhum aparelho.',
    scan: { devices: [] },
    adapter: ADAPTER,
    vehicle: { ...CAN, ecus: [engine()] },
    transport: TIMING,
    expected: { connection: 'NO_DEVICE_FOUND' },
  },
];

export const DEFAULT_SCENARIO_ID = 'sem-falhas';

export function findScenario(id: string): SimScenario {
  const scenario = SCENARIOS.find((s) => s.id === id);
  if (!scenario) throw new Error(`Cenário desconhecido: ${id}`);
  return scenario;
}
