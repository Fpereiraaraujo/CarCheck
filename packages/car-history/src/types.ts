/**
 * Contrato do histórico do carro (ADR 0034). O app grava `TripProfile` e monta `CarHistoryInput`;
 * o cálculo devolve `CarHistoryReport`. Mudar este arquivo muda os dois lados: combine antes.
 *
 * Regras que valem para todos os campos:
 * - `null` ou ausente = não foi lido. Nunca é zero.
 * - Horários em ms desde 1970; temperaturas em °C; dinheiro em centavos.
 * - O relatório só traz códigos e números. Os textos ficam no app.
 */

// ---------- Entrada: o que o app grava em cada viagem ----------

/** Formato do resumo da viagem. Resumos de formatos diferentes nunca são comparados. */
export const TRIP_PROFILE_VERSION = 1;

/** O que é medido. Unidades: rpm, °C, V, %, %, kPa, g/s, °C, %, %. */
export const METRICS = [
  'ENGINE_RPM',
  'COOLANT_TEMP',
  /** Tensão vista pelo módulo do motor (com o motor ligado, mostra a carga do alternador). */
  'CONTROL_MODULE_VOLTAGE',
  /** Correção de combustível de curto e de longo prazo. */
  'SHORT_FUEL_TRIM_1',
  'LONG_FUEL_TRIM_1',
  'INTAKE_PRESSURE',
  'MAF_FLOW',
  'INTAKE_AIR_TEMP',
  /** Só existem quando o Ao vivo estava aberto durante a viagem. */
  'ENGINE_LOAD',
  'THROTTLE_POS',
] as const;
export type Metric = (typeof METRICS)[number];

/**
 * Como o carro estava no trecho. CRUISE_*: velocidade quase constante (até 3 km/h de diferença
 * entre duas leituras com até 5 s de intervalo), pela faixa em km/h. IDLE: parado com o motor
 * girando. OTHER: o resto (acelerando, freando, abaixo de 40 km/h).
 */
export const REGIMES = [
  'IDLE',
  'CRUISE_40_59',
  'CRUISE_60_79',
  'CRUISE_80_99',
  'CRUISE_100_UP',
  'OTHER',
] as const;
export type Regime = (typeof REGIMES)[number];

/** WARM: a partir de 70 °C. UNKNOWN: sem leitura da temperatura nos últimos 2 min. */
export const ENGINE_TEMPS = ['COLD', 'WARM', 'UNKNOWN'] as const;
export type EngineTemp = (typeof ENGINE_TEMPS)[number];

export interface MetricStats {
  /** Quantas leituras entraram. */
  n: number;
  mean: number;
  /** Desvio padrão das leituras (populacional); 0 com uma leitura só. */
  sd: number;
  min: number;
  max: number;
}

/** Soma dos trechos da viagem na mesma condição. Só existe se houve trecho nela. */
export interface ConditionSummary {
  regime: Regime;
  engine: EngineTemp;
  /** Tempo e distância com velocidade lida nas duas pontas do trecho. */
  ms: number;
  km: number;
  /**
   * Combustível estimado e o tempo e a distância em que ele pôde ser estimado. km/l da condição =
   * fuelKm / liters, nunca km / liters. Tudo null sem estimativa (diesel, falta de leitura de ar).
   */
  liters: number | null;
  fuelKm: number | null;
  fuelMs: number | null;
  metrics: Partial<Record<Metric, MetricStats>>;
}

export type TripFuelKind = 'GASOLINE' | 'ETHANOL';

/** Uma viagem resumida. O id é o mesmo da viagem no diário. Só dados de scanner real são gravados. */
export interface TripProfile {
  v: typeof TRIP_PROFILE_VERSION;
  id: string;
  carId: string;
  startedAt: number;
  endedAt: number;
  km: number;
  movingMs: number;
  idleMs: number;
  /** Tempo sem leitura de velocidade: viagem com muita falha representa mal o carro. */
  missedMs: number;
  /** Quantas vezes o carro parou depois de andar: indica trânsito. */
  stops: number;
  /** Combustível considerado. Em flex é o do último abastecimento anotado, não uma medição. */
  fuel: TripFuelKind | null;
  /** true: flex sem abastecimento anotado, tratado como gasolina. */
  fuelAssumed: boolean;
  /** Como o ar foi obtido. MAP é mais impreciso; não compare consumo de métodos diferentes. */
  fuelMethod: 'MAF' | 'MAP' | null;
  /** Temperatura do motor e do ar na primeira leitura, se ela veio nos 3 primeiros minutos. */
  coolantStart: number | null;
  intakeAirStart: number | null;
  /**
   * Tempo do começo da viagem até 80 °C. Só quando começou abaixo de 50 °C. A viagem começa quando
   * o carro anda, não na partida. null: não começou frio, não chegou lá ou não foi lido.
   */
  warmUpMs: number | null;
  /** Nível do tanque em %, na primeira e na última leitura. Poucos carros informam. */
  fuelLevelStart: number | null;
  fuelLevelEnd: number | null;
  conditions: ConditionSummary[];
}

/** Trecho entre dois tanques cheios: consumo real, anotado pela pessoa. */
export interface TankInterval {
  endAt: number;
  km: number;
  liters: number;
  kmPerL: number;
  /** null: mistura ou tipo não anotado. */
  fuel: 'GASOLINE' | 'ETHANOL' | 'DIESEL' | null;
}

/** Último preço pago por litro em cada combustível. */
export interface FuelPrice {
  fuel: 'GASOLINE' | 'ETHANOL' | 'DIESEL';
  centsPerLiter: number;
  at: number;
}

/** Teste de bateria feito pela pessoa. Volts null: aquela parte não foi medida. */
export interface BatteryPoint {
  at: number;
  restingV: number | null;
  crankV: number | null;
  chargingV: number | null;
}

/**
 * Serviço anotado pela pessoa: depois dele, o normal do carro pode mudar de propósito. `items` usa
 * os ids de manutenção do app (OIL, AIR_FILTER, SPARK_PLUGS, COOLANT, BATTERY...) ou REPAIR.
 */
export interface ServiceEvent {
  at: number;
  items: string[];
}

export interface CarHistoryInput {
  now: number;
  carId: string;
  /** Da mais antiga para a mais nova, só deste carro. */
  trips: readonly TripProfile[];
  tanks: readonly TankInterval[];
  prices: readonly FuelPrice[];
  battery: readonly BatteryPoint[];
  services: readonly ServiceEvent[];
}

// ---------- Saída: o que mudou no carro ----------

/** O que o relatório acompanha. */
export type Signal =
  /** Consumo estimado em viagens parecidas. */
  | 'CONSUMPTION'
  | 'COOLANT_TEMP'
  | 'WARM_UP'
  | 'CHARGING_VOLTAGE'
  | 'BATTERY_RESTING'
  | 'BATTERY_CRANK'
  | 'FUEL_TRIM'
  | 'IDLE_RPM'
  | 'AIR_FLOW';

/**
 * LEARNING: ainda faltam viagens parecidas. STABLE: dentro do que é normal neste carro.
 * CHANGED: mudou, e a mudança se repetiu. NOT_AVAILABLE: o carro não informa o que é preciso.
 */
export type SignalState = 'LEARNING' | 'STABLE' | 'CHANGED' | 'NOT_AVAILABLE';

/** Outra explicação que os dados não descartam. O app mostra junto com a mudança. */
export type OtherExplanation =
  | 'TRAFFIC'
  | 'FUEL_TYPE'
  | 'AIR_CONDITIONING'
  | 'WEATHER'
  | 'SHORT_TRIPS'
  | 'RECENT_SERVICE'
  | 'ESTIMATE_ERROR';

export interface MoneyImpact {
  /** Gasto a mais por mês. Sempre positivo. */
  monthlyCents: number;
  /** De onde saiu, para a tela mostrar a conta. */
  kmPerMonth: number;
  centsPerLiter: number;
  fuel: TripFuelKind;
  usualKmPerL: number;
  recentKmPerL: number;
}

export interface SignalReport {
  signal: Signal;
  state: SignalState;
  /** Viagens, tanques ou testes comparáveis que existem e quantos são necessários. */
  have: number;
  need: number;
  /** Condição comparada (ex.: cruzeiro a 80-99 com motor quente). null: não depende dela. */
  condition: { regime: Regime; engine: EngineTemp } | null;
  /** O normal deste carro: valor do meio e faixa. null enquanto aprende. */
  usual: { value: number; low: number; high: number } | null;
  /** O valor recente, na mesma unidade. */
  recent: number | null;
  /** Só em CHANGED. */
  change: {
    direction: 'UP' | 'DOWN';
    /** Diferença relativa ao normal (0,16 = 16%). null quando porcentagem não faz sentido. */
    ratio: number | null;
    /** Quando a mudança começou a aparecer. */
    since: number;
    confidence: 'LOW' | 'MEDIUM' | 'HIGH';
    /** Ids das viagens que mostram a mudança. */
    tripIds: string[];
    otherExplanations: OtherExplanation[];
    /** Só em CONSUMPTION, com preço e quilometragem conhecidos e confiança MEDIUM ou HIGH. */
    money: MoneyImpact | null;
  } | null;
}

export interface CarHistoryReport {
  v: 1;
  carId: string;
  at: number;
  /** Um item por sinal, na ordem de `Signal`. */
  signals: SignalReport[];
}

/**
 * O cálculo: função pura (mesma entrada, mesma saída), sem relógio, rede, armazenamento ou
 * sorteio. Nunca lança erro por dado estranho: o que não dá para usar fica de fora.
 */
export type AnalyzeCarHistory = (input: CarHistoryInput) => CarHistoryReport;
