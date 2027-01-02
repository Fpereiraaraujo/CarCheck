import {
  XRAY_BODIES,
  XRAY_CHECKS,
  XRAY_PARTS,
  XRAY_QUALITIES,
  XRAY_READINGS,
  XRAY_SIMULATIONS,
  XRAY_SYSTEMS,
} from './xrayParts';
import type {
  Completeness,
  ConnectionErrorCode,
  DtcState,
  EcuRequestId,
  ExecutionStatus,
  LimitationCode,
  NotQueriedSystem,
  QueryStatus,
  ReadinessMonitorId,
  Severity,
  TroubleCode,
} from '@carcheck/obd-core';

import type { DashboardLight } from '@/dashboard/dashboardLights';

import { explainDtc, isManufacturerSpecific } from './dtcCatalog';
import { privacy } from './privacy';

/**
 * Todos os textos exibidos ao usuário ficam aqui, para revisão em um só lugar.
 * Regras (CLAUDE.md): nada de "100% saudável", "seguro para dirigir" ou nota 0–100;
 * português simples, sem jargão; código técnico só em "Detalhes técnicos".
 */

export interface MessageWithAction {
  title: string;
  body: string;
  action: string;
}

/** As 12 situações da seção 11 do briefing, mais cancelamento e build sem scanner. */
export type ProblemSituation =
  | ConnectionErrorCode
  | 'COMMUNICATION_FAILURE'
  | 'PARTIAL_READING'
  | 'NO_INTERNET'
  | 'DATA_UNAVAILABLE';

export const copy = {
  expanded: {
    title: 'Diagnóstico expandido',
    subtitle: 'Compatibilidade e sensores avançados do veículo',
    intro:
      'O scanner informa quais parâmetros oferece. Suporte declarado não significa que o sensor já foi lido ou validado.',
    review:
      'Esta tela mostra só o que a central do seu carro diz oferecer. O app ainda não lê o valor destes 17 parâmetros neste carro: por enquanto a leitura só está liberada nos carros de teste.',
    /** Uma linha no alto; o texto inteiro fica no "ⓘ" da tela. */
    short: {
      offline: 'Conecte o scanner para ver o que o seu carro oferece',
      simulated: 'Laboratório: valores fictícios, não são do seu carro',
      ready: 'Leitura liberada neste carro, com ele parado',
      review: 'A leitura dos valores ainda não está liberada neste carro',
    },
    gauge: { none: 'sem mapa', of: (total: number) => `de ${total}`, caption: 'oferecidos' },
    safetySteps: {
      place: 'Local aberto e ventilado',
      gear: 'Câmbio em P, ou ponto morto no manual',
      brake: 'Freio de mão puxado',
      stop: 'Algo estranho no painel? Desconecte o scanner',
    },
    safetyCheck:
      'O app confere velocidade zero antes e depois de cada leitura e para no primeiro problema.',
    sensors: 'Os 17 sensores',
    sensorsHint: 'Toque em um sensor para ver os detalhes',
    groups: {
      engine: 'Motor',
      fuel: 'Combustível',
      oxygen: 'Sondas',
      catalyst: 'Catalisador',
      hybrid: 'Híbrido',
    },
    groupCount: (n: number, total: number) => `${n} de ${total}`,
    groupLabel: (name: string, n: number, total: number) =>
      `${name}: ${n} de ${total} oferecidos pela central`,
    shortStatus: {
      ADVERTISED: 'Oferecido',
      NOT_ADVERTISED: 'Não oferecido',
      UNKNOWN: 'Sem mapa',
    },
    notRead: 'Não lido',
    readingStep: (n: number, total: number) => `Lendo ${n} de ${total}`,
    details: 'Detalhes técnicos',
    compatibility: 'Compatibilidade deste carro',
    compatibilityHint: 'Protocolo e último mapa salvo',
    realReady:
      'Teste no carro liberado: o app lê só o que a central diz oferecer, com o carro parado.',
    confirmCarTitle: (car: string) => `O scanner está no ${car}?`,
    confirmCarBody:
      'O app não sabe em que carro o scanner está. Se for outro carro, não continue: esta leitura só está liberada para o carro acima.',
    confirmCar: 'Sim: parado, em P ou ponto morto, freio puxado',
    readOne: 'Ler agora',
    readAll: (n: number) => (n === 1 ? 'Ler o parâmetro oferecido' : `Ler os ${n} oferecidos`),
    simulated: 'Laboratório simulado — valores fictícios, não são dados do seu carro.',
    noConnection: 'Conecte o scanner para consultar o mapa de compatibilidade desta sessão.',
    protocol: 'Protocolo informado',
    engine: (value: string) => `motor ${value.trim() || 'não informado'}`,
    unknownProtocol: 'Não informado',
    pilotTitle: 'Pré-validação das leituras reais',
    pilotIntro:
      'Baseada apenas nos mapas recebidos na conexão. Não certifica o sensor nem autoriza novas consultas.',
    pilotCount: (n: number, total: number) =>
      `${n} de ${total} candidatos cumprem os pré-requisitos iniciais`,
    pilotStatus: {
      HEADERS_REQUIRED: 'O adaptador não identificou os cabeçalhos das respostas.',
      PROTOCOL_UNVERIFIED: 'O carro usa um protocolo que ainda não entrou nos testes iniciais.',
      RESPONDER_UNVERIFIED: 'Não foi possível confirmar a central do motor.',
      SPEED_UNVERIFIED: 'Velocidade não anunciada pela mesma central.',
      MAP_VERIFIED: 'A central do motor respondeu de forma consistente e informa a velocidade.',
    },
    pilotUnknown: 'Pré-requisitos ainda não avaliados nesta conexão.',
    pilotCandidate: 'Candidato à validação; leitura real bloqueada',
    pilotBlocked: 'Fora dos pré-requisitos do piloto inicial',
    pilotSafety:
      'A próxima etapa exige revisão independente, comparação com equipamento de referência e teste estacionado. Nenhuma consulta adicional é enviada agora.',
    simulatedSafety:
      'Ensaio com valores fictícios: nada é pedido a um carro de verdade nesta tela.',
    simulatedPilotCandidate: 'Candidato ao ensaio no laboratório',

    observed: 'Último mapa salvo para este veículo',
    observedAt: (date: string) => `Observado em ${date}`,
    historyOnly: 'Registro histórico, não confirma o suporte na sessão atual.',
    confirm: 'Confirmo que o scanner está no carro selecionado',
    save: 'Registrar compatibilidade deste carro',
    saved: 'Compatibilidade registrada localmente.',
    saveFailed: 'Não foi possível registrar. Confira os dados do veículo e tente novamente.',
    count: (count: number, total: number) =>
      `${count} de ${total} parâmetros novos anunciados na central`,
    status: {
      ADVERTISED: 'Suporte anunciado',
      NOT_ADVERTISED: 'Não anunciado no mapa recebido',
      UNKNOWN: 'Mapa não obtido',
    },
    labels: {
      ENGINE_OIL_TEMP: 'Temperatura do óleo do motor',
      FUEL_PRESSURE_GAUGE: 'Pressão manométrica do combustível',
      FUEL_RAIL_RELATIVE: 'Pressão da flauta relativa ao coletor',
      FUEL_RAIL_GAUGE: 'Pressão manométrica da flauta (injeção direta/diesel)',
      OXYGEN_VOLTAGE_1: 'Sonda convencional 1 — tensão',
      OXYGEN_VOLTAGE_2: 'Sonda convencional 2 — tensão',
      OXYGEN_WIDE_VOLTAGE_RATIO_1: 'Sonda larga 1 — razão ar/combustível (λ)',
      OXYGEN_WIDE_VOLTAGE_RATIO_2: 'Sonda larga 2 — razão ar/combustível (λ)',
      OXYGEN_WIDE_CURRENT_RATIO_1: 'Sonda larga 1 (corrente) — razão λ',
      OXYGEN_WIDE_CURRENT_RATIO_2: 'Sonda larga 2 (corrente) — razão λ',
      CATALYST_B1S1_TEMP: 'Catalisador — banco 1, sensor 1',
      CATALYST_B2S1_TEMP: 'Catalisador — banco 2, sensor 1',
      CATALYST_B1S2_TEMP: 'Catalisador — banco 1, sensor 2',
      CATALYST_B2S2_TEMP: 'Catalisador — banco 2, sensor 2',
      ETHANOL_PERCENT: 'Percentual de etanol informado',
      HYBRID_REMAINING_LIFE: 'Indicação de vida restante do conjunto híbrido',
      ENGINE_FUEL_RATE: 'Vazão de combustível do motor',
    },
    /** Nome curto do bloco; o nome completo aparece ao tocar. */
    shortLabels: {
      ENGINE_OIL_TEMP: 'Óleo do motor',
      FUEL_PRESSURE_GAUGE: 'Pressão da linha',
      FUEL_RAIL_RELATIVE: 'Flauta, relativa',
      FUEL_RAIL_GAUGE: 'Flauta, manométrica',
      OXYGEN_VOLTAGE_1: 'Convencional 1',
      OXYGEN_VOLTAGE_2: 'Convencional 2',
      OXYGEN_WIDE_VOLTAGE_RATIO_1: 'Larga 1',
      OXYGEN_WIDE_VOLTAGE_RATIO_2: 'Larga 2',
      OXYGEN_WIDE_CURRENT_RATIO_1: 'Larga 1, corrente',
      OXYGEN_WIDE_CURRENT_RATIO_2: 'Larga 2, corrente',
      CATALYST_B1S1_TEMP: 'Banco 1, sensor 1',
      CATALYST_B2S1_TEMP: 'Banco 2, sensor 1',
      CATALYST_B1S2_TEMP: 'Banco 1, sensor 2',
      CATALYST_B2S2_TEMP: 'Banco 2, sensor 2',
      ETHANOL_PERCENT: 'Etanol',
      HYBRID_REMAINING_LIFE: 'Vida restante',
      ENGINE_FUEL_RATE: 'Vazão',
    },
    hybridNote:
      'A indicação do conjunto híbrido é informada pela central: não equivale a SOC, SOH ou diagnóstico de bateria.',
    test: 'Ensaiar leitura simulada',
    oilNote:
      'A temperatura é informada pela central e pode ser inferida por ela, em vez de medida diretamente.',
    reading: 'Lendo…',
    busy: 'Outra operação está em andamento ou o scanner não está pronto.',
    results: {
      REVIEW_REQUIRED: 'Leitura não liberada para este carro ou esta versão do app.',
      PILOT_INELIGIBLE: 'Não cumpre os pré-requisitos do piloto inicial.',
      SPEED_UNKNOWN: 'Não foi possível confirmar velocidade zero.',
      MOVING: 'O carro está andando. Pare para ler.',
      CANCELLED: 'Consulta cancelada.',
      CONNECTION_LOST: 'Conexão encerrada.',
    },
    other:
      'Temperatura do câmbio, pressão individual dos pneus, contadores de combustão detalhados, parâmetros diesel avançados e baterias EV exigem perfis autorizados por fabricante. Não há perfis OEM verificados nesta versão.',
    tests: 'Autotestes já disponíveis',
    testsHint:
      'Resultados de sonda, catalisador e falhas de combustão quando a central responde ao modo 06. Não são contadores ao vivo.',
  },
  manufacturerCoverage: {
    title: 'Cobertura por fabricante',
    intro:
      'Histórico de respostas dos módulos deste veículo. Não é uma homologação nem prova de que um sensor pode ser lido.',
    noCar: 'Cadastre o veículo com marca, modelo, ano e motor para registrar observações.',
    unsupported:
      'Não temos uma sondagem específica documentada para a marca cadastrada. As leituras OBD2 genéricas continuam disponíveis conforme a central.',
    short: {
      none: 'Nenhum módulo registrado ainda',
      some: 'Freio ABS, airbag e câmbio',
      off: 'Sem busca específica para este carro',
    },
    noRecords: 'Nenhuma observação de módulos registrada para esta versão do veículo.',
    storeBlocked:
      'A busca de módulos está bloqueada nesta versão por segurança. Os registros anteriores são apenas históricos.',
    openTest: 'Abrir teste do scanner',
    openTestHint:
      'Sondagem existente de Kia/Hyundai, apenas leitura. Faça o teste com o carro parado.',
    method: {
      CAN: 'Busca pela rede principal do carro',
      KLINE: 'Busca pela linha K (carros mais antigos)',
    },
    attempts: { CAN: ['UDS', 'KWP'], KLINE: ['Pedido 1', 'Pedido 2'] },
    statuses: {
      DATA: 'Dados recebidos, não validados',
      NEGATIVE: 'Recusa recebida',
      NO_DATA: 'Sem resposta observada',
      ERROR: 'Erro de comunicação',
    },
    confirm: 'Confirmo que o scanner está neste carro e quero registrar a observação',
    saved: 'Observação registrada neste celular.',
    failed: 'Não foi possível registrar a observação. Confira a conexão e o carro selecionado.',
    scope:
      'O registro guarda somente o tipo de resposta, protocolo e veículo. Nenhuma nova consulta é enviada.',
    remainingTitle: 'Leituras específicas ainda em validação',
    remaining: [
      'Temperatura do câmbio',
      'Pressão individual dos pneus',
      'Contadores detalhados de combustão',
      'Pressão específica do turbo',
      'Dados avançados de diesel',
      'Bateria de híbridos e elétricos',
    ],
    unavailable: 'Sem perfil OEM validado',
  },
  benchmark: {
    beforeAfter: 'Comparar com diagnóstico anterior',
    beforeAfterNote:
      'Somente diagnósticos do mesmo veículo, origem e com leitura de códigos comparável. Códigos que não reaparecem não comprovam que o reparo resolveu a causa.',
    quoteTitle: 'Comparar orçamentos de oficinas',
    quoteExplain:
      'Informe os valores totais recebidos de duas oficinas, incluindo peças e mão de obra, para calcular a diferença.',
    quoteFirst: 'Orçamento A (R$)',
    quoteSecond: 'Orçamento B (R$)',
    quoteInvalid: 'Informe um valor válido em reais, por exemplo 350,00.',
    quoteDifference: (value: string) => `Diferença entre os orçamentos: ${value}`,
    quoteCaveat:
      'Compare serviços, peças e garantias equivalentes. Os valores são informados por você, não são estimativas de mercado e não ficam salvos.',
    batteryTitle: 'Histórico real da tensão em repouso',
    batteryFirst: (date: string, volts: string) => `Primeira medição: ${volts} · ${date}`,
    batteryLast: (date: string, volts: string) => `Última medição: ${volts} · ${date}`,
    batteryChange: (delta: string, count: number) => `Variação: ${delta} V em ${count} medições`,
    batteryNeed:
      'São necessárias pelo menos três medições reais em repouso vinculadas ao mesmo carro.',
    batteryCaveat:
      'Compare medições em condições semelhantes. Temperatura, carga e precisão do scanner influenciam a tensão. Esta evolução não prevê falhas nem substitui um teste profissional.',
    sensorCompare: 'Comparar sensores na sessão',
    sensorFirst: 'Primeiro sensor',
    sensorSecond: 'Segundo sensor',
    sensorSelect: 'Selecione dois sensores distintos com leituras válidas.',
    sensorScale:
      'Mesmo eixo de tempo, escalas verticais independentes. Compare a variação temporal, não a altura das linhas. Lacunas são períodos sem dados válidos.',
    candidateCompare: 'Comparar carros avaliados',
    candidateChoose: 'Escolha outro candidato',
    candidateFields: [
      'Veículo',
      'Preço anunciado',
      'Km declarado',
      'Checklist manual',
      'Códigos observados',
      'Histórico documental',
    ],
    candidateCaveat:
      'A comparação não classifica a segurança nem comprova a condição do veículo. Dados declarados ou de teste não equivalem a leituras reais. Uma lista vazia de códigos não descarta falhas.',
    notInformed: 'Não informado ou não avaliado',
    noObservedCodes: 'Nenhum código observado',
    checklistCount: (bad: number, total: number) => `${bad} apontamento(s) em ${total} resposta(s)`,
    origins: { REAL: 'Real', SIMULATED: 'Simulação', REPLAY: 'Reprodução' },
    testHistory: 'Consulta fictícia (sandbox)',
    liveHistory: 'Consulta real registrada (ver detalhes)',
    historyFindings: (count: number) => `${count} categoria(s) com apontamento`,
    completeness: {
      COMPLETE: 'Consultas planejadas concluídas',
      PARTIAL: 'Leitura parcial',
      INCONCLUSIVE: 'Leitura inconclusiva',
    },
    diagnosticPdf: 'Compartilhar relatório PDF',
    exportBusy: 'Preparando arquivo...',
    exportFailed: 'Não foi possível compartilhar o arquivo. Tente novamente.',
    exportFallback: 'PDF indisponível neste aparelho; foi oferecido o relatório em texto.',
    expenseExport: 'Exportar gastos do período (CSV)',
    expenseFileTitle: 'Gastos registrados no RaioX Motor',
    expenseColumns: ['Data', 'Categoria', 'Valor (R$)', 'Quilometragem (km)', 'Litros'],
    expenseExportNote:
      'Exporta somente os gastos lançados no período e carro selecionados, sem observações ou identificadores pessoais.',
    driveExport: 'Exportar diário de viagens (CSV)',
    driveExportNote:
      'Inclui os registros do carro selecionado, com a origem de cada viagem e estimativas identificadas. Não inclui coordenadas GPS.',
    driveColumns: [
      'Início',
      'Fim',
      'Origem',
      'Distância (km)',
      'Tempo em movimento (min)',
      'Tempo parado com motor ligado (min)',
      'Vel. máxima (km/h)',
      'Combustível estimado (L)',
      'Consumo estimado (km/L)',
      'Encerramento',
    ],
  },
  common: {
    appName: 'RaioX Motor',
    back: 'Voltar',
    backHome: 'Voltar ao início',
    today: 'Hoje',
    yesterday: 'Ontem',
    moreInfo: 'Saiba mais',
    cancel: 'Cancelar',
    tryAgain: 'Tentar de novo',
    simulatedBanner: 'Modo demonstração: dados simulados. Nenhum carro de verdade foi lido.',
    replayBanner: 'Dados de uma gravação. Não é uma leitura ao vivo do carro.',
    stale: 'leitura antiga',
    unavailable: 'Indisponível',
    noResponse: 'Sem resposta',
    invalid: 'Resposta inválida',
    notRequested: 'Não consultado',
    noData: 'Sem resposta do carro',
  },

  onboarding: {
    title: 'Bem-vindo ao RaioX Motor',
    intro: 'Antes de começar, três coisas importantes:',
    items: [
      {
        icon: 'search',
        title: 'O que o app faz',
        body: 'Com um scanner OBD2 encaixado no carro, ele lê os códigos de falha e alguns sensores do motor e explica em português simples.',
      },
      {
        icon: 'lock-closed',
        title: 'O que ele não faz',
        body: 'Lê os dados do carro. Só apaga códigos de falha quando você pede, com conferências de segurança. Não substitui um mecânico e não garante que o carro está sem problemas.',
      },
      {
        icon: 'shield-checkmark',
        title: 'Faça a verificação com o carro parado',
        body: 'Freio de mão puxado e câmbio em P (ou ponto morto). Motor ligado só em lugar aberto. Nunca use o celular dirigindo.',
      },
    ],
    start: 'Entendi, vamos começar',
  },

  compare: {
    newCode: 'Novo desde a última verificação',
    title: (when: string) => `Comparado com a verificação de ${when}`,
    noChange: 'Os mesmos códigos da verificação anterior.',
    noneBoth: 'Nenhum código de falha nas duas verificações.',
    newCount: (n: number) =>
      n === 1 ? '1 código novo nesta leitura.' : `${n} códigos novos nesta leitura.`,
    missing: (codes: string) => `Não apareceram desta vez: ${codes}.`,
    missingNote:
      'Um código que sumiu não quer dizer que o problema foi resolvido. Alguns voltam depois de alguns trajetos.',
  },

  share: {
    button: 'Compartilhar resultado',
    heading: (when: string) => `RaioX Motor: verificação de ${when}`,
    simulated: 'ATENÇÃO: DADOS SIMULADOS. Nenhum carro de verdade foi lido.',
    assessment: 'Avaliação',
    mil: 'Luz de injeção',
    codes: 'Códigos de falha',
    noCodes: 'Nenhum código lido nas consultas que responderam.',
    codesUnread:
      'Leitura incompleta: nem todas as consultas de falhas responderam. Isso não quer dizer que não há falhas.',
    readings: 'Leituras',
    incomplete: 'Consultas não concluídas',
    readiness: 'Autotestes da central',
    readinessIncomplete: 'Não concluídos',
    panel: 'Luzes acesas no painel',
    panelNone: 'nenhuma',
    panelSource: '(informado por quem usa o app)',
    scope:
      'Leitura genérica OBD2 do motor e emissões. ABS, airbag, câmbio e outros módulos não foram consultados.',
    footer: 'Gerado pelo app RaioX Motor. Não substitui a avaliação de um mecânico.',
  },

  live: {
    title: 'Dados ao vivo',
    open: 'Ver dados ao vivo',
    screenTitle: 'RaioX Live',
    modes: { ESSENTIAL: 'Painel', SPORT: 'Esportivo', ADVANCED: 'Sensores' },
    modesLabel: 'Modo de visualização',
    statusLive: 'Ao vivo',
    statusStopped: 'Parado',
    statusOffline: 'Desconectado',
    speedUnit: 'km/h',
    /** Referência genérica (não é do fabricante), a mesma dos alertas. */
    normalNote:
      '"Normal" é uma referência geral, não do fabricante: temperatura abaixo de 112 °C e tensão de 12 a 15 V.',
    /** Fim da escala dos mostradores; ilustrativo, não é o limite do motor nem do carro. */
    rpmMax: '7 mil',
    speedMax: '220',
    rpmUnit: 'rpm',
    toolsTitle: 'Ao volante',
    scannerLabel: 'Scanner',
    scannerState: (name: string, demo: boolean) =>
      demo ? `${name} · demonstração` : `${name} · conectado`,
    updatedLabel: 'Atualizado',
    justNow: 'agora mesmo',
    rpmScale: 'Escala × 1.000 rpm · ilustrativa',
    sensorsCount: (n: number) => (n === 1 ? '1 sensor' : `${n} sensores`),
    rate: (perSecond: string) => `Rotação: ${perSecond} leituras/s (medido)`,
    updatedNow: 'Atualizado agora',
    lastValid: 'Última leitura válida',
    historyTag: 'Histórico',
    source: 'Central do motor',
    categories: { ALL: 'Todos', ENGINE: 'Motor', ELECTRIC: 'Elétrico', EMISSIONS: 'Emissões' },
    droppedExtra: 'Parou de responder; volta a ser lido na próxima conexão',
    chartHint: 'Último minuto · toque num sensor para ver o gráfico',
    unsupported: 'Não informado por este carro',
    sportPick: 'Para escolher os indicadores daqui, fixe até 4 sensores com a estrela em Sensores.',
    tiles: {
      COOLANT_TEMP: 'Temperatura',
      VEHICLE_SPEED: 'Velocidade',
      ENGINE_LOAD: 'Carga do motor',
      CONTROL_MODULE_VOLTAGE: 'Tensão da central',
      THROTTLE_POS: 'Acelerador',
      ENGINE_RPM: 'Rotação',
      INTAKE_AIR_TEMP: 'Ar de admissão',
      INTAKE_PRESSURE: 'Pressão do coletor',
      MAF_FLOW: 'Fluxo de ar',
      TIMING_ADVANCE: 'Avanço da ignição',
      SHORT_FUEL_TRIM_1: 'Correção curta',
      LONG_FUEL_TRIM_1: 'Correção longa',
      BARO_PRESSURE: 'Pressão atmosférica',
      FUEL_LEVEL: 'Combustível',
    },
    introShort: 'Dirigindo, deixe o celular com o passageiro.',
    intro:
      'Funciona com o carro parado ou andando. A rotação e a velocidade atualizam a cada segundo; as outras leituras, a cada poucos segundos.',
    starting: 'Lendo os primeiros valores…',
    stop: 'Parar',
    resume: 'Continuar',
    chartsTitle: 'Últimos segundos',
    stoppedBody: 'Leitura parada.',
    notConnected: 'Conecte o scanner para ver os dados ao vivo.',
    connect: 'Conectar o scanner',
    updatedAt: (time: string) => `Atualizado às ${time}`,
    frozenAt: (time: string) => `Leitura parada. Valores da última atualização, às ${time}.`,
    layout: {
      edit: 'Personalizar',
      done: 'Concluir',
      reset: 'Restaurar ordem',
      hint: 'Fixe com a estrela os sensores que quer no topo e use as setas para mudar a ordem. Fica salvo para este carro.',
      pin: (name: string) => `Fixar no topo: ${name}`,
      unpin: (name: string) => `Tirar do topo: ${name}`,
      up: (name: string) => `Subir: ${name}`,
      down: (name: string) => `Descer: ${name}`,
    },
  },

  /** Gravação de sessão do Ao vivo (guia visual: "Gravar sessão"). */
  recording: {
    start: 'Gravar sessão',
    stop: 'Parar gravação',
    recording: (time: string) => `Gravando · ${time}`,
    readings: (n: number) => (n === 1 ? '1 leitura' : `${n} leituras`),
    hint: 'Grava as leituras enquanto o Ao vivo está lendo. Fica só no celular.',
    saved: 'Sessão salva.',
    open: 'Ver sessão',
    nothing: 'Nada foi gravado: nenhuma leitura chegou.',
    title: 'Sessões gravadas',
    subtitle: 'Leituras do Ao vivo que você gravou',
    empty: 'Nenhuma sessão gravada. No Ao vivo, toque em "Gravar sessão".',
    openItem: (when: string) => `Abrir sessão de ${when}`,
    minutes: (min: number, sec: number) =>
      min > 0 ? `${min} min ${String(sec).padStart(2, '0')} s` : `${sec} s`,
    simulated: 'Simulada',
    ends: {
      USER: 'Parada por você',
      DISCONNECTED: 'Parou quando o scanner desconectou',
      LIMIT: 'Parou sozinha no limite de 20 minutos',
    },
    detailTitle: 'Sessão gravada',
    duration: 'Duração',
    sensorsTitle: 'Sensores',
    noValid: 'Sem leituras válidas deste sensor.',
    exportCsv: 'Exportar CSV',
    exportDialog: 'Exportar sessão',
    exportFailed: 'Não foi possível exportar agora. Tente de novo.',
    csvNote: 'Uma linha por leitura, com horário. Lacunas ficam vazias, sem valor inventado.',
    remove: 'Apagar sessão',
    removeTitle: 'Apagar esta sessão?',
    removeBody: 'As leituras gravadas somem do celular. Não dá para desfazer.',
    notFound: 'Sessão não encontrada.',
  },

  /** Detalhe de um sensor ao vivo (guia visual, tela 05). */
  sensor: {
    open: (name: string) => `Ver detalhes: ${name}`,
    details: 'Ver detalhes do sensor',
    notFound: 'Sensor não encontrado.',
    windowsLabel: 'Período do gráfico',
    windows: { '30S': '30 s', '5MIN': '5 min', SESSION: 'Sessão' },
    windowCaption: {
      '30S': 'Últimos 30 segundos de leitura',
      '5MIN': 'Últimos 5 minutos de leitura',
      SESSION: 'Desde a conexão com o scanner',
    },
    min: 'Mínimo',
    average: 'Média',
    max: 'Máximo',
    validCount: (valid: number, missing: number) =>
      `${valid === 1 ? '1 leitura válida' : `${valid} leituras válidas`}${
        missing > 0 ? ` · ${missing} sem resposta (não entram na conta)` : ''
      }`,
    noSamples: 'Ainda não há leituras válidas neste período.',
    gapsNote: 'Trechos sem leitura ficam em branco no gráfico; o app não inventa valores.',
    meaningTitle: 'O que significa?',
    referenceNote:
      'Os valores normais variam de carro para carro. O app não julga esta leitura sozinho.',
    sourceTitle: 'Origem do dado',
    source: 'Central do motor, pelo scanner',
    sourceSimulated: 'Simulado (modo demonstração)',
    sourceReplay: 'Gravação (não é leitura ao vivo)',
    interval: (seconds: string) => `1 leitura a cada ${seconds} s (medido)`,
    intervalUnknown: 'Frequência ainda não medida',
    sessionOnly: 'As leituras ficam só no celular e somem na próxima conexão.',
    compareLabel: 'Comparar com',
    compareNote:
      'Cada sensor tem a sua escala: os números da esquerda são deste sensor e os da direita, do outro, na cor da linha.',
    compareEmpty: (name: string) => `${name}: sem leituras válidas neste período.`,
    meaning: {
      ENGINE_RPM:
        'Quantas voltas por minuto o motor está dando. Com o motor quente e sem acelerar, costuma ficar estável; logo após a partida a frio, é normal ficar um pouco mais alta.',
      VEHICLE_SPEED:
        'Velocidade calculada pela central do motor. Pode diferir um pouco do painel, que costuma marcar a mais.',
      COOLANT_TEMP:
        'Temperatura do líquido de arrefecimento do motor. Sobe nos primeiros minutos com o motor ligado e depois se estabiliza. Se a luz de temperatura acender no painel, procure um mecânico.',
      ENGINE_LOAD:
        'Quanto do esforço possível o motor está fazendo, calculado pela central. Sem acelerar, costuma ser baixo; sobe quando o motor trabalha mais.',
      THROTTLE_POS:
        'Abertura do acelerador informada pela central. Sem pisar no pedal, fica no mínimo do seu carro, que nem sempre é 0%.',
      CONTROL_MODULE_VOLTAGE:
        'Tensão elétrica que chega à central do motor. Com o motor ligado, reflete o sistema de carga; com o motor desligado, reflete a bateria.',
      INTAKE_AIR_TEMP:
        'Temperatura do ar que entra no motor. Costuma ficar perto da temperatura ambiente e sobe com o motor quente e o carro parado.',
      INTAKE_PRESSURE:
        'Pressão do ar dentro do coletor de admissão, depois do acelerador. Sem acelerar, fica bem abaixo da pressão atmosférica; sobe quando o acelerador abre.',
      MAF_FLOW:
        'Quanto ar entra no motor por segundo, medido pelo sensor de fluxo de ar. Sobe com a rotação e com o acelerador.',
      TIMING_ADVANCE:
        'Quantos graus antes do ponto morto superior a faísca acontece no primeiro cilindro. A central muda isso o tempo todo conforme a rotação e a carga.',
      SHORT_FUEL_TRIM_1:
        'Quanto a central está ajustando a mistura de ar e combustível agora, a partir da sonda. Oscilar em volta de zero é o funcionamento normal desse ajuste.',
      LONG_FUEL_TRIM_1:
        'Ajuste da mistura que a central aprendeu com o tempo. Valores longe de zero por muito tempo podem indicar algo a conferir com um mecânico; o limite varia por carro.',
      BARO_PRESSURE:
        'Pressão do ar em volta do carro, que depende da altitude. Serve de referência para outras leituras da central.',
      FUEL_LEVEL:
        'Nível do tanque como a central informa, em porcentagem. A boia oscila em curvas, subidas e logo após abastecer; o valor não é calibrado pelo app.',
    },
  },

  /** Central de alertas (19/12/2026). */
  notifications: {
    channels: {
      'alertas-criticos': 'Críticos: pare o carro',
      'alertas-falhas-v2': 'Falhas e luz de injeção',
      'alertas-combustivel-v2': 'Combustível',
      'alertas-temperatura-v2': 'Temperatura do motor',
      'alertas-eletrica-v2': 'Sistema elétrico',
      'alertas-limites-v2': 'Seus limites de sensor',
      'alertas-conexao-v2': 'Conexão com o scanner',
      viagens: 'Resumo das viagens',
      manutencao: 'Lembretes de manutenção',
      avisos: 'Avisos do RaioX Motor',
      monitoramento: 'Monitoramento em andamento',
    },
    channelDescriptions: {
      'alertas-criticos': 'Superaquecimento do motor. Vibração mais forte.',
      'alertas-falhas-v2': 'Novos códigos de falha e luz de injeção acesa.',
      'alertas-combustivel-v2': 'Nível de combustível baixo, lido da central do carro.',
      'alertas-temperatura-v2': 'Temperatura do líquido de arrefecimento alta.',
      'alertas-eletrica-v2': 'Tensão baixa com o motor ligado.',
      'alertas-limites-v2': 'Limites que você definiu nos sensores.',
      'alertas-conexao-v2': 'Scanner desconectado e monitoramento encerrado.',
      viagens: 'Distância, tempo e consumo quando a viagem termina.',
      manutencao: 'Lembretes programados de manutenção.',
      avisos: 'Avisos enviados pelo RaioX Motor pela internet.',
      monitoramento: 'Notificação fixa enquanto o RaioX Motor lê o carro em segundo plano.',
    },
    permission: {
      denied:
        'As notificações do RaioX Motor estão bloqueadas no Android. Os alertas continuam na central do app.',
      openSettings: 'Abrir configurações',
    },
  },
  monitor: {
    title: 'Monitoramento em segundo plano',
    screenTitle: 'Monitoramento',
    intro:
      'Com o scanner conectado, o RaioX Motor continua lendo temperatura, tensão, combustível e a luz de injeção com o app minimizado ou a tela bloqueada, e avisa por notificação.',
    startTitle: 'Receba avisos com a tela apagada',
    startBody:
      'O app continua lendo os sensores e avisa por notificação quando um limite é passado.',
    start: 'Começar a monitorar',
    stop: 'Parar monitoramento',
    running: 'Monitorando',
    runningSince: (time: string) => `Desde ${time}`,
    lastRead: (time: string) => `Última leitura às ${time}`,
    waitingFirst: 'Aguardando a primeira leitura…',
    movingHint: 'Carro em movimento: nada para olhar aqui. Os alertas chegam por notificação.',
    demo: 'Demonstração: dados simulados, nenhum carro real está sendo lido.',
    needScanner: 'Conecte o scanner para monitorar. Sem scanner, nada é lido.',
    connect: 'Conectar o scanner',
    foregroundOnly:
      'Este build não tem o serviço de segundo plano: o monitoramento só funciona com o app aberto.',
    startFailed:
      'O Android não deixou começar o monitoramento em segundo plano. Abra o app e tente de novo com ele na tela.',
    permissionDenied:
      'Sem permissão de notificação: o monitoramento roda, mas os alertas só aparecem dentro do app.',
    battery:
      'Alguns celulares (Samsung, Xiaomi e outros) fecham apps em segundo plano para economizar bateria. Se o monitoramento parar sozinho, deixe o RaioX Motor "Sem restrições" em Bateria.',
    batterySettings: 'Abrir configurações de bateria',
    readsWhat:
      'O app só lê: velocidade, rotação, temperatura, tensão, combustível e luz de injeção. Nada é enviado à internet e nada é escrito no carro.',
    ended: {
      USER: 'Você parou o monitoramento.',
      NOTIFICATION: 'Parado pela notificação.',
      APP_CLOSED: 'O app foi fechado, então o monitoramento parou.',
      DISCONNECTED: 'O scanner desconectou. O monitoramento parou e nada foi simulado.',
      NO_DATA: 'O carro parou de responder (provavelmente foi desligado). Monitoramento encerrado.',
      ENGINE_OFF:
        'O motor ficou desligado por 10 minutos com a ignição ligada. O monitoramento parou para não gastar a bateria do carro.',
      START_FAILED: 'O Android não deixou começar o monitoramento em segundo plano.',
    },
    notification: {
      title: 'Monitorando seu carro',
      titleDemo: 'Demonstração em andamento',
      text: (car: string) => (car ? `${car} · alertas ligados` : 'Alertas ligados'),
      textAt: (car: string, time: string) =>
        car ? `${car} · última leitura às ${time}` : `Última leitura às ${time}`,
      driving: (time: string) => `Gravando a viagem desde ${time} · alertas ligados`,
      reconnecting: 'O scanner caiu. Tentando conectar de novo…',
      stop: 'Parar',
    },
    homeChip: 'Monitorando em segundo plano',
  },
  alerts: {
    title: 'Notificações',
    bellLabel: (n: number) =>
      n === 0 ? 'Notificações, nenhuma nova' : `Notificações, ${n} ${n === 1 ? 'nova' : 'novas'}`,
    filters: {
      all: 'Todas',
      unread: 'Não lidas',
      critical: 'Críticas',
      archived: 'Arquivadas',
    },
    attention: 'Pedem atenção',
    openCount: (n: number) =>
      n === 0 ? 'Nenhum alerta aberto' : `${n} ${n === 1 ? 'alerta aberto' : 'alertas abertos'}`,
    unreadSummary: (n: number) =>
      n === 0 ? 'Tudo lido' : `${n} ${n === 1 ? 'não lida' : 'não lidas'}`,
    carFilter: 'Carro',
    allCars: 'Todos',
    markAllRead: 'Marcar todas como lidas',
    markAllShort: 'Marcar lidas',
    settings: 'Configurar alertas',
    empty: 'Nenhuma notificação por aqui.',
    emptyHint:
      'O RaioX Motor avisa quando uma verificação ou o Ao vivo encontram algo, e quando uma manutenção se aproxima. Sem alertas não quer dizer que o carro está sem problemas.',
    emptyFiltered: 'Nenhuma notificação com esses filtros.',
    today: 'Hoje',
    yesterday: 'Ontem',
    unreadDot: 'Não lida',
    categories: {
      diagnostic: 'Falhas',
      fuel: 'Combustível',
      temperature: 'Temperatura',
      electrical: 'Elétrica',
      sensor: 'Seus limites',
      maintenance: 'Manutenção',
      connection: 'Conexão',
      trip: 'Viagens',
      service: 'Avisos do RaioX Motor',
    },
    severity: {
      info: 'Informativo',
      success: 'Concluído',
      warning: 'Atenção',
      critical: 'Crítico',
    },
    status: {
      active: 'Ativo',
      resolved: 'Encerrado',
      unconfirmed: 'Não apareceu mais',
    },
    source: {
      ecu: 'Leitura da central do veículo',
      scanner: 'Medido pelo scanner',
      manual: 'Informado por você',
      calculated: 'Calculado pelo app',
      scheduled: 'Lembrete programado',
      remote: 'Enviado pelo RaioX Motor',
    },
    simulated: 'Dados simulados',
    demoCar: 'Demonstração',
    noCar: 'Sem carro cadastrado',
    detail: {
      title: 'Detalhes do alerta',
      occurrences: (n: number) => `Aconteceu ${n} vezes`,
      car: 'Veículo',
      status: 'Situação',
      source: 'Origem do dado',
      observedLabel: 'Lido em',
      createdLabel: 'Avisado em',
      resolvedLabel: 'Encerrado em',
      occurrencesLabel: 'Repetições',
      facts: 'Sobre este alerta',
      causes: 'Possíveis causas',
      limitations: 'Limitações',
      open: 'Ver detalhes',
      openTarget: {
        sensor: 'Ver o sensor',
        bateria: 'Testar a bateria',
        documentos: 'Abrir vencimentos',
        resultado: 'Ver o resultado',
        falha: 'Entender a falha',
        manutencao: 'Abrir manutenção',
        conexao: 'Conectar o scanner',
        diagnostico: 'Fazer uma verificação',
      } as Record<string, string>,
      ai: 'Analisar com Mecânico IA',
      archive: 'Arquivar',
      unarchive: 'Tirar do arquivo',
      markUnread: 'Marcar como não lida',
      notFound: 'Este alerta não existe mais.',
      readNotResolved:
        'Ler a notificação não resolve o problema: a situação acima vem das leituras.',
    },
    banner: {
      see: 'Ver detalhes',
      dismiss: 'Dispensar',
      dismissLabel: 'Dispensar aviso',
      more: (n: number) => `+${n} ${n === 1 ? 'aviso' : 'avisos'}`,
    },
    fuel: {
      early: {
        title: 'Combustível abaixo de 20%',
        body: (v: string) => `Nível de combustível: ${v}.`,
      },
      low: {
        title: 'Combustível baixo',
        body: (v: string) => `Seu combustível está acabando: ${v}.`,
      },
      veryLow: {
        title: 'Combustível muito baixo',
        body: (v: string) => `Restam ${v} no tanque. Abasteça assim que for seguro.`,
      },
      note: 'Última leitura válida da central do veículo. A boia oscila em curvas, subidas e logo após abastecer; o app não calibra esse valor nem calcula autonomia.',
      unsupported: 'Este carro não informou o nível de combustível.',
    },
    temperature: {
      critical: {
        title: 'Temperatura do motor muito alta',
        body: (v: string) =>
          `O líquido de arrefecimento está em ${v} há mais de 20 segundos. Quando for seguro, pare e desligue o motor.`,
      },
      user: {
        title: 'Temperatura acima do seu limite',
        body: (v: string, limit: string) =>
          `Líquido de arrefecimento em ${v} (seu limite: ${limit}).`,
      },
      note: '112 °C é uma referência genérica, não do fabricante do seu carro. Confira o marcador de temperatura do painel, que continua sendo o aviso oficial.',
    },
    electrical: {
      charging: {
        title: 'Tensão baixa com o motor ligado',
        body: (v: string) =>
          `A central informou ${v} com o motor funcionando por mais de 30 segundos. Pode indicar que a bateria não está sendo carregada.`,
      },
      overcharge: {
        title: 'Tensão alta demais com o motor ligado',
        body: (v: string) =>
          `A central informou ${v} com o motor funcionando por mais de 30 segundos. Pode indicar carga em excesso, que estraga a bateria e a parte elétrica. Procure um eletricista.`,
        note: 'Referência genérica para sistemas de 12 V: acima de 15,5 V. Não é a faixa do fabricante. Confirme com um multímetro.',
      },
      note: 'Uma leitura de tensão não basta para condenar bateria ou alternador. 12,8 V é uma referência genérica para sistemas de 12 V. Use o teste de bateria e confirme com um eletricista.',
    },
    sensor: {
      above: (name: string) => `${name} acima do seu limite`,
      below: (name: string) => `${name} abaixo do seu limite`,
      body: (v: string, limit: string) => `Leitura: ${v} (seu limite: ${limit}).`,
      note: 'Limite escolhido por você no detalhe do sensor. Não é uma faixa do fabricante.',
    },
    dtc: {
      title: (code: string) => `Nova falha detectada: ${code}`,
      pendingTitle: (code: string) => `Falha pendente: ${code}`,
      body: (meaning: string, state: string) => `${meaning}. Situação: ${state}.`,
      unknownMeaning: 'Código sem explicação no catálogo do app',
      note: 'O código não confirma sozinho qual componente está defeituoso. A central de alertas nunca apaga códigos.',
      gone: 'Não apareceu na última leitura válida. Isso não confirma que o problema foi reparado.',
      mil: {
        title: 'Luz de injeção acesa',
        body: (n: number) =>
          n > 0
            ? `A central do motor acendeu a luz de injeção e informa ${n} ${n === 1 ? 'código' : 'códigos'}. Com o carro parado, faça uma verificação.`
            : 'A central do motor acendeu a luz de injeção. Com o carro parado, faça uma verificação.',
        note: 'Lida pelo monitoramento em segundo plano. A luz sozinha não diz qual é o problema: a verificação lê os códigos.',
        gone: 'A luz apagou na última leitura válida. Isso não confirma que o problema foi reparado.',
      },
    },
    diagnosticDone: {
      title: 'Verificação concluída',
      none: 'Nenhum código de falha nos sistemas consultados.',
      codes: (n: number) =>
        `${n} ${n === 1 ? 'código de falha encontrado' : 'códigos de falha encontrados'}.`,
      incomplete: 'Parte da leitura não foi concluída. Veja o resultado.',
    },
    maintenance: {
      soon: (item: string) => `${item}: manutenção próxima`,
      overdue: (item: string) => `${item}: manutenção atrasada`,
      remainingKm: (dueKm: string, left: string) => `Próxima em ${dueKm}. Restam ${left}.`,
      passedKm: (dueKm: string, over: string) => `Previsto para ${dueKm}. Passou ${over}.`,
      remainingDays: (date: string, days: number) =>
        days === 0
          ? `Vence hoje (${date}).`
          : `Vence em ${days} ${days === 1 ? 'dia' : 'dias'} (${date}).`,
      passedDate: (date: string) => `Prazo programado ultrapassado (${date}).`,
      staleKm: (date: string) =>
        `A quilometragem foi informada em ${date}; o que falta em km pode estar desatualizado.`,
      generic: 'Intervalo genérico de partida, não do manual do seu carro. Ajuste em Manutenção.',
      done: {
        title: 'Manutenção registrada',
        body: (items: string) => `${items}.`,
      },
      closed: 'Registrada uma nova troca ou ajustado o intervalo.',
    },
    documents: {
      soon: (name: string) => `${name}: vencimento próximo`,
      overdue: (name: string) => `${name}: data vencida`,
      passed: (date: string) => `A data anotada era ${date}. Se já resolveu, atualize no app.`,
      note: 'Data anotada por você. O app não consulta o Detran nem a seguradora.',
      closed: 'Data atualizada ou removida.',
    },
    connection: {
      lost: {
        title: 'Conexão com o scanner perdida',
        body: 'A leitura parou. Alertas abertos continuam valendo até uma nova leitura válida.',
      },
    },
    monitorStopped: {
      title: 'Monitoramento encerrado',
      lost: 'O scanner desconectou no caminho',
    },
    drive: {
      title: 'Viagem gravada',
      body: (km: string, time: string, kmPerL: string | null) =>
        kmPerL ? `${km} em ${time} · ${kmPerL} estimado` : `${km} em ${time}`,
      minutes: (h: number, m: number) =>
        h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`,
    },
    native: {
      channel: 'Alertas do carro',
      seeInCar: 'Ver no carro',
    },
    settingsScreen: {
      title: 'Configurar alertas',
      intro:
        'Escolha o que o RaioX Motor acompanha. Leituras do carro só acontecem com o scanner conectado: com o app aberto ou no monitoramento em segundo plano. Com o scanner desligado chegam só os lembretes de manutenção e os avisos do RaioX Motor.',
      sections: {
        car: 'Leituras do carro',
        driving: 'Com o carro andando',
        maintenance: 'Manutenção',
        delivery: 'Como avisar',
      },
      fuel: 'Combustível baixo',
      fuelThreshold: 'Avisar abaixo de',
      fuelEarly: 'Aviso informativo abaixo de 20%',
      fuelHint: 'Sugestão inicial do app, não um limite do fabricante.',
      diagnostic: 'Novos códigos de falha',
      temperature: 'Temperatura do motor',
      electrical: 'Sistema elétrico',
      sensorLimits: 'Limites que você definiu nos sensores',
      maintenanceSoon: 'Manutenções próximas',
      maintenanceOverdue: 'Manutenções atrasadas',
      kmBefore: 'Avisar a partir de',
      daysBefore: 'Avisar com antecedência de',
      kmOption: (km: string) => `${km} km antes`,
      daysOption: (d: number) => (d === 0 ? 'Na data' : `${d} dias antes`),
      connection: 'Conexão do scanner',
      drivingWatch: 'Continuar lendo ao dirigir',
      drivingWatchHint:
        'Quando o scanner conecta, o app segue lendo mesmo com o mapa aberto ou a tela apagada. Uma notificação fixa mostra que está ligado.',
      tripSummary: 'Resumo quando a viagem termina',
      native: 'Notificações do celular',
      nativeHint:
        'Mostra os alertas importantes na barra do Android. O sistema pode pedir permissão.',
      nativeDenied:
        'O Android não deu permissão. Libere as notificações do RaioX Motor nas configurações do celular.',
      nativeBlocked:
        'Ligado aqui, mas o Android está bloqueando as notificações do app. Com o app fora da tela, nenhum alerta vai chegar.',
      nativeUnavailable: 'Este build do app não tem notificações. Instale a versão mais nova.',
      remote: 'Avisos do RaioX Motor (pela internet)',
      remoteHint:
        'Novidades e avisos importantes do app. Nada da leitura do seu carro é enviado: o servidor só guarda o endereço de notificação deste celular.',
      remoteUnavailable: 'Este build não tem o Firebase configurado.',
      remoteNoServer: 'Servidor do RaioX Motor não configurado neste build.',
      remoteError: 'Não foi possível falar com o servidor agora. O app tenta de novo depois.',
      androidChannels: 'Som e tela de bloqueio por tipo',
      androidChannelsHint:
        'Abre as configurações do Android, onde cada tipo de alerta tem seu canal.',
      monitor: 'Monitoramento em segundo plano',
      monitorHint: 'Continua lendo o carro com o app minimizado ou a tela bloqueada.',
      sound: 'Som',
      vibration: 'Vibração',
      soundHint: 'O volume e o modo silencioso do celular continuam valendo.',
      pending: 'Ainda não disponível: resumo semanal e anexos nas manutenções.',
    },
  },

  tabs: {
    home: 'Início',
    live: 'Ao vivo',
    diagnostic: 'Diagnóstico',
    garage: 'Meu carro',
    ai: 'IA',
  },

  /** Cartão do carro (Início e Garagem). */
  vehicleHero: {
    label: 'Meu veículo',
    empty: 'Cadastre o seu carro',
    emptyHint: 'Modelo, ano e motor. Fica só no celular.',
    open: (name: string) => `Abrir meu veículo: ${name}`,
    noCheck: 'Sem verificação',
    partial: 'Verificação parcial',
    noCodes: 'Sem códigos de falha',
    codes: (n: number) => (n === 1 ? '1 código de falha' : `${n} códigos de falha`),
    simulated: 'Verificação simulada',
  },

  garageHub: {
    title: 'Minha garagem',
    subtitle: 'Seu carro, verificações e cuidados',
    overview: 'Visão do veículo',
    mileage: 'Quilometragem',
    mileageByYou: 'Quilometragem, informada por você',
    mileageEmpty: 'Não informada',
    lastCheck: 'Último diagnóstico',
    lastCheckAt: (time: string) => `Último diagnóstico, às ${time}`,
    lastCheckNone: 'Nenhum',
    sections: {
      care: 'Cuidados',
      fuel: 'Uso e registros',
      buy: 'Valor e troca',
    },
    rows: {
      vehicle: { title: 'Dados do carro', subtitle: 'Modelo, ano, motor e quilometragem' },
      history: { title: 'Histórico de verificações', subtitle: 'Resultados e registros' },
      maintenance: { title: 'Manutenções', subtitle: 'Óleo, filtros, pneus e revisões' },
      expenses: { title: 'Gastos', subtitle: 'Combustível, peças e serviços' },
      battery: { title: 'Bateria e partida', subtitle: 'Mede a bateria, a partida e a carga' },
      fuelups: { title: 'Abastecimentos', subtitle: 'km/l real do tanque e custo por km' },
      fuel: { title: 'Medir consumo', subtitle: 'Quantos km por litro numa viagem (estimado)' },
      drives: { title: 'Diário de viagens', subtitle: 'Trajetos, consumo e estilo de direção' },
      purchase: { title: 'Vou comprar um carro', subtitle: 'Roteiro e laudo para a compra' },
    },
    tiles: {
      vehicle: 'Dados do carro',
    },
    worth: { title: 'Quanto vale o meu carro', subtitle: 'Consulte a Tabela FIPE' },
    buy: { title: 'Vou comprar outro carro', subtitle: 'Vistoria, scanner e laudo em PDF' },
    /** O que cada bloco mostra: o dado que já existe ou o próximo passo. */
    now: {
      maintenanceStart: 'Registrar a última troca',
      overdue: (n: number) => (n === 1 ? '1 item vencido' : `${n} itens vencidos`),
      soon: (n: number) => (n === 1 ? '1 item chegando' : `${n} itens chegando`),
      upToDate: 'Em dia',
      documentsStart: 'Informar as datas',
      documentOverdue: (name: string) => `${name} vencido`,
      documentToday: (name: string) => `${name} vence hoje`,
      documentDays: (name: string, days: number) =>
        `${name} em ${days === 1 ? '1 dia' : `${days} dias`}`,
      expensesMonth: (money: string) => `${money} neste mês`,
      expensesStart: 'Nada neste mês',
      fuelAverage: (value: string) => `${value} km/l de média`,
      fuelups: (n: number) => (n === 1 ? '1 registrado' : `${n} registrados`),
      fuelStart: 'Registrar o primeiro',
      lastDrive: (km: string, when: string) => `${km} km · ${when}`,
      drivesStart: 'Nenhuma ainda',
      batteryAt: (when: string) => `Medida em ${when}`,
      batteryStart: 'Medir agora',
      checks: (n: number) => (n === 1 ? '1 verificação' : `${n} verificações`),
      checksStart: 'Nenhuma ainda',
      consumption: 'Medir numa viagem',
      simulated: (text: string) => `${text} (simulado)`,
    },
  },

  settings: {
    title: 'Ajustes',
    open: 'Abrir ajustes',
    sections: {
      look: 'Aparência',
      scanner: 'Scanner',
      notices: 'Avisos',
      data: 'Seus dados',
      help: 'Ajuda',
    },
    rows: {
      autoConnect: { title: 'Conectar sozinho', subtitle: 'Liga no scanner ao abrir o app' },
      scannerTest: { title: 'Testar o scanner', subtitle: 'Confere se o adaptador responde' },
      safety: {
        title: 'Segurança do scanner',
        subtitle: 'Estado do carro, encerrar a conexão e retirar',
      },
      alerts: { title: 'Alertas e notificações', subtitle: 'Limites, lembretes e avisos' },
      monitor: {
        title: 'Monitoramento em segundo plano',
        subtitle: 'Continua lendo com o app minimizado',
      },
      backup: { title: 'Cópia de segurança', subtitle: 'Guardar tudo num arquivo ou restaurar' },
      help: { title: 'Como usar e dúvidas', subtitle: 'Passo a passo, glossário e perguntas' },
      privacy: { title: 'Privacidade', subtitle: 'O que fica no celular e o que sai dele' },
    },
  },

  liveMore: {
    title: 'Mais do Ao vivo',
    recordings: { title: 'Sessões gravadas', subtitle: 'Leituras gravadas, com exportação' },
    performance: { title: 'Desempenho', subtitle: '0 a 100 km/h e retomada de 60 a 100' },
  },

  ai: {
    title: 'RaioX AI',
    limitations: 'Limites desta análise',
    badge: 'Em breve',
    intro:
      'Um assistente que explica o resultado da verificação em linguagem simples, com o contexto do seu carro.',
    willDo: 'O que ele vai fazer',
    items: [
      'Explicar códigos de falha e luzes acesas, com hipóteses e o que conferir primeiro.',
      'Dizer o que a leitura não cobre e o que ainda falta consultar.',
      'Responder dúvidas sobre os dados ao vivo e os autotestes da central.',
    ],
    limits:
      'Ele só lê os dados que você autorizar. Não manda comandos para o carro e não substitui a avaliação de um mecânico.',
    notYet: 'Ainda não está disponível nesta versão do app. Nenhuma resposta aqui é inventada.',
    seeResult: 'Ver o último resultado',
    intelligence: {
      chat: {
        noCarBody: 'A conversa é sobre um carro da sua garagem. Cadastre o seu em poucos toques.',
        hello: (car: string, when: string) => `Li o seu ${car} em ${when}.`,
        helloUnchecked: (car: string) =>
          `Ainda não li o seu ${car} com o scanner. Já posso tirar dúvidas sobre ele e, depois de uma verificação, explico o que ela encontrou.`,
        localNote: 'Resumo feito no celular. Pergunte abaixo para conversar com a IA.',
        knows: (car: string) => `O que a IA sabe do ${car}`,
        starters: [
          'O que merece atenção no meu carro?',
          'O que devo resolver primeiro?',
          'A bateria e o alternador estão bem?',
          'A temperatura do motor está normal?',
          'O que está vencendo na manutenção?',
          'Meu consumo está bom?',
          'O que eu digo na oficina?',
        ],
        generalStarters: [
          'Que cuidados meu carro costuma pedir?',
          'A luz da injeção acendeu. E agora?',
          'O que está vencendo na manutenção?',
          'Que barulhos pedem oficina logo?',
        ],
        placeholder: 'Pergunte sobre o seu carro',
        thinking: 'Olhando os dados do seu carro…',
        stop: 'Parar',
        retry: 'Tentar de novo',
        invalid:
          'Essa pergunta não foi enviada. Tire placa, chassi, e-mail, documento ou localização e pergunte de novo.',
        showDetails: 'Ver detalhes',
        hideDetails: 'Esconder detalhes',
        good: 'A resposta ajudou',
        bad: 'A resposta não ajudou',
        clearFocus: (about: string) => `Tirar o assunto ${about}`,
        alert: 'o alerta',
        askCode: (code: string) =>
          `O que o código ${code} quer dizer no meu carro e o que eu faço?`,
        askSensor: (name: string) => `O que a leitura "${name}" diz do meu carro?`,
        askAlert: 'Por que recebi este alerta e o que eu faço?',
        clearTitle: 'Apagar esta conversa?',
        clearBody: 'Ela sai deste celular e não dá para recuperar.',
      },
      odometer: 'Quilometragem informada',
      tankConsumption: 'Consumo médio pelos tanques cheios',
      maintenanceOk: 'Prazo registrado em dia',
      trimmed: 'Parte dos dados do carro ficou de fora desta pergunta por causa do tamanho.',
      maintenanceOverdue: 'Prazo registrado vencido',
      maintenanceSoon: 'Prazo registrado próximo',
      genericInterval: 'Intervalo genérico, confirme no manual',
      tripEstimate: 'Consumo estimado na última medição',
      stoppedOnly: 'A conversa espera o carro parar. Estacione e volte aqui.',
      noCar: 'Cadastre ou selecione um veículo para analisar.',
      noReading:
        'Ainda não há leitura real com vínculo confirmado a este veículo. Faça uma nova verificação.',
      historyOnly:
        'O contexto usa leituras salvas, com a data informada. Ele não representa a condição atual do veículo.',
      scope: 'A análise cobre apenas os dados coletados. Não substitui a avaliação de um mecânico.',
      catalogLimit:
        'As explicações do catálogo são orientações gerais e ainda exigem revisão técnica.',
      catalogReference: 'Cadastro técnico do catálogo',
      catalogOnly: 'Referência geral, sem confirmação deste código no veículo',
      sourceLabels: {
        ECU: 'Central do veículo',
        SCANNER: 'Scanner',
        USER: 'Registro do usuário',
        CATALOG: 'Catálogo',
        RULE: 'Regra local',
        TRIP: 'Viagem',
      },
      readingAvailable: 'Disponível',
      reference: 'Referência',
      valueKind: { MEASURED: 'Medido', CALCULATED: 'Calculado', ESTIMATED: 'Estimado' },
      mil: 'Luz de injeção',
      milOn: 'A central informou luz de injeção acesa na verificação.',
      codesFound: (codes: string) => `Códigos observados: ${codes}.`,
      incomplete: 'A verificação de falhas foi incompleta.',
      interrupted: 'A verificação foi interrompida.',
      attention: 'Há observações que merecem atenção.',
      observationsOnly:
        'Dados disponíveis para interpretação. Uma leitura isolada não confirma o estado geral do carro.',
      notConfigured:
        'A conversa ainda não está disponível nesta versão. A análise feita no celular funciona normalmente.',
      question: 'Sua pergunta',
      send: 'Perguntar',
      processing: 'Consultando a inteligência…',
      failure: 'Não consegui falar com a IA agora. Confira a internet e tente de novo.',
      quota: 'O limite de perguntas foi atingido. Espere um minuto; se continuar, tente amanhã.',
      consent:
        'Ao perguntar, você autoriza o RaioX Motor a enviar à OpenAI a pergunta, as últimas mensagens e o resumo dos dados do carro. Não inclua placa, VIN, localização, nomes ou dados pessoais.',
      explain: 'Entender com a RaioX AI',
      partCoverage: {
        codes: 'A central do motor registra códigos genéricos desta região.',
        otherModule: 'Quem vigia esta peça é outro módulo, fora desta verificação.',
        none: 'Peça mecânica, sem código próprio.',
      },
      partTitle: (part: string) => `Sobre: ${part}`,
      sections: {
        findings: 'O que os dados mostram',
        possibleCauses: 'Causas possíveis',
        missingData: 'Dados que faltam',
        recommendedChecks: 'Próximos passos',
        limitations: 'Limites desta resposta',
      },
      clear: 'Apagar conversa',
      shareAnalysis: 'Compartilhar resposta',
      history: 'Histórico de análises',
      localSaved: 'Análise local',
      aiSaved: 'Análise com IA',
      clearHistory: 'Apagar histórico de análises',
      sources: 'Dados utilizados',
      feedbackSaved: 'Obrigado pela avaliação.',
      feedbackFailed: 'Não deu para registrar a avaliação agora.',
      report: {
        action: 'Denunciar resposta',
        title: 'O que há de errado nesta resposta?',
        privacy: 'O texto da resposta vai para a equipe do RaioX Motor e é apagado em 90 dias.',
        reasons: {
          OFFENSIVE: 'É ofensiva',
          DANGEROUS: 'Pode causar um acidente',
          OTHER: 'Outro problema',
        },
        sent: 'Denúncia enviada. Obrigado por avisar.',
        failed: 'Não deu para enviar a denúncia agora. Tente de novo mais tarde.',
      },
    },
  },

  vehicleSetup: {
    welcomeTitle: 'Bem-vindo ao RaioX Motor',
    welcomeIntro:
      'Vamos cadastrar seu carro em poucos toques. Fica salvo só neste celular: sem conta, sem placa, sem chassi.',
    welcomeStart: 'Cadastrar meu carro',
    welcomePurchase: 'Quero comprar um veículo',
    welcomeSkip: 'Agora não',
    addTitle: 'Novo veículo',
    editTitle: 'Trocar modelo do carro',
    step: (n: number, total: number) => `Passo ${n} de ${total}`,
    steps: {
      make: 'Qual a marca?',
      model: 'Qual o modelo?',
      year: 'Qual o ano do modelo?',
      version: 'Qual a versão?',
      confirm: 'Confira o seu carro',
      manual: 'Cadastro manual',
    },
    yearHint: 'É o segundo ano do documento (ex.: 2010/2011 → 2011).',
    searchMake: 'Buscar marca',
    searchModel: 'Buscar modelo',
    searchVersion: 'Buscar versão',
    searchHint: 'Digite parte do nome',
    noResults: 'Nada encontrado com esse nome.',
    tooMany: (shown: number, total: number) =>
      `Mostrando ${shown} de ${total}. Digite para filtrar.`,
    versionsCount: (n: number) => (n === 1 ? '1 versão' : `${n} versões`),
    notFound: 'Não encontrei meu carro',
    notFoundHint: 'Cadastre à mão: marca, modelo e o que mais souber.',
    emptyCatalog:
      'O catálogo de veículos ainda não está disponível nesta versão. Cadastre o seu carro à mão.',
    back: 'Voltar',
    save: 'Salvar carro',
    saveAndOpen: 'Salvar e começar',
    notInformed: 'Não informado pela fonte',
    specEngine: 'Motor',
    specTransmission: 'Câmbio',
    specFuel: 'Combustível',
    sourceLine: (name: string, date: string) =>
      date ? `Fonte: ${name} (consultado em ${date}).` : `Fonte: ${name}.`,
    noObdClaim:
      'O catálogo não diz se o carro é compatível com o scanner. Isso só a verificação com o scanner mostra.',
    completeLater: 'O que faltar você completa depois em Meu carro.',
    full: (max: number) => `A garagem tem no máximo ${max} carros.`,
    makeLogo: (name: string) => `Marca ${name}`,
    gearbox: {
      M: 'Manual',
      A: 'Automático',
      CVT: 'CVT',
      DCT: 'Dupla embreagem',
      AMT: 'Automatizado',
      DHT: 'Híbrido (DHT)',
    },
    gears: (label: string, n: number) => `${label} de ${n} ${n === 1 ? 'marcha' : 'marchas'}`,
    yearSource: 'Ano conforme a tabela do Inmetro em que a versão aparece.',
  },

  carSwitcher: {
    title: 'Seus veículos',
    active: 'Em uso',
    use: (name: string) => `Usar ${name}`,
    add: 'Adicionar veículo',
    manage: 'Editar ou excluir',
  },

  catalogInfo: {
    title: 'Catálogo de veículos',
    none: 'Nenhum catálogo instalado. O cadastro é feito à mão.',
    summary: (makes: number, models: number, versions: number) =>
      `${makes} marcas, ${models} modelos e ${versions} versões.`,
    version: (v: number) => `Versão do catálogo: ${v}`,
  },

  vehicle: {
    title: 'Meu carro',
    intro: 'Fica salvo só no seu celular. O app não pede placa, chassi nem nome.',
    make: 'Marca',
    makeHint: 'Ex.: Kia',
    model: 'Modelo',
    modelHint: 'Ex.: Cerato',
    year: 'Ano do modelo',
    yearHint: 'Ex.: 2011',
    engine: 'Motor',
    engineHint: 'Ex.: 1.6',
    transmission: 'Câmbio',
    transmissions: { MANUAL: 'Manual', AUTOMATIC: 'Automático', CVT: 'CVT' },
    fuel: 'Combustível',
    fuels: { FLEX: 'Flex', GASOLINE: 'Gasolina', ETHANOL: 'Etanol', DIESEL: 'Diesel' },
    save: 'Salvar',
    cancel: 'Cancelar',
    edit: 'Editar dados do carro',
    remove: 'Remover carro',
    removeTitle: 'Remover o carro?',
    removeBody:
      'Os dados do carro, a manutenção e os gastos dele saem do celular. O histórico de verificações continua.',
    emptyTitle: 'Nenhum carro cadastrado',
    emptyBody:
      'Cadastrar é opcional. Com o modelo salvo, o app mostra qual carro você está verificando.',
    add: 'Cadastrar meu carro',
    needName: 'Preencha a marca ou o modelo.',
    badYear: (min: number, max: number) => `Use um ano entre ${min} e ${max}.`,
    engineLabel: (engine: string) => `Motor ${engine}`,
    versionLabel: 'Versão',
    versionHint: 'Ex.: EX 1.6 16V (opcional)',
    editCatalog: 'Trocar marca, modelo ou versão',
    editManual: 'Editar à mão',
    fromCatalog: 'Escolhido no catálogo',
    manualEntry: 'Cadastrado à mão',
    forCar: (name: string) => `Carro: ${name}`,
  },

  history: {
    title: 'Histórico',
    failed:
      'Não deu para acessar o histórico agora. Isso não quer dizer que ele está vazio. Veja se o celular tem espaço livre.',
    retry: 'Tentar de novo',
    intro: 'As verificações ficam guardadas só neste celular. Nada é enviado para a internet.',
    empty: 'Nenhuma verificação guardada ainda. Depois da primeira, ela aparece aqui.',
    loading: 'Carregando…',
    codes: (n: number) => (n === 1 ? '1 código de falha' : `${n} códigos de falha`),
    noCodes: 'Nenhum código lido',
    codesUnread: 'Nem todas as consultas de falhas responderam',
    simulated: 'Simulado',
    open: (when: string) => `Abrir verificação de ${when}`,
    clear: 'Apagar todo o histórico',
    clearTitle: 'Apagar o histórico?',
    clearBody:
      'Todas as verificações guardadas neste celular serão apagadas. Não dá para desfazer.',
    remove: 'Apagar esta verificação',
    removeTitle: 'Apagar esta verificação?',
    removeBody: 'Ela some do histórico deste celular. Não dá para desfazer.',
    confirm: 'Apagar',
    cancel: 'Cancelar',
    detailTitle: (when: string) => `Verificação de ${when}`,
    notFound: 'Esta verificação não está mais no histórico.',
  },

  centralTests: {
    entry: 'Foto da falha e testes da central',
    entryHint: 'Como estava o motor quando a luz acendeu e o resultado dos autotestes',
    title: 'Foto da falha e testes',
    intro:
      'Leituras padrão da central do motor, só leitura. Nada é alterado no carro. Use com o carro parado.',
    notConnected: 'Conecte o scanner para ler.',
    reading: 'Lendo a central…',
    busy: 'O scanner está ocupado. Tente de novo em alguns segundos.',
    connectionLost: 'A conexão com o scanner caiu. Conecte de novo.',
    cancelled: 'Leitura cancelada.',
    freeze: {
      title: 'Foto da falha',
      body: 'A central guarda os valores dos sensores no instante em que acendeu a luz. Ajuda o mecânico a ver se falhou frio, quente, parado ou andando.',
      read: 'Ler a foto da falha',
      dtc: (code: string) => `Foto tirada quando apareceu o código ${code}`,
      none: 'A central não tem foto guardada agora (sem código, ou os códigos foram apagados).',
      unsupported: 'A central não respondeu ao pedido da foto da falha.',
      empty: 'A central guardou o código, mas não mandou os valores.',
      missing: 'Sensores que a central não guardou ficam de fora.',
    },
    tests: {
      title: 'Testes da central',
      body: 'A central testa sozinha catalisador, sondas, EVAP e falha de ignição, e guarda o resultado com os limites dela. Um teste fora do limite pode virar código depois.',
      read: 'Ler os testes da central',
      moving: (kmh: number) =>
        `O carro está andando (${Math.round(Number(kmh))} km/h). Pare para ler os testes.`,
      speedUnknown: 'Não deu para confirmar que o carro está parado, então nada foi lido.',
      notCan: 'Este carro usa um protocolo antigo, cujo formato o app ainda não interpreta.',
      unsupported: 'A central não respondeu aos testes (modo 06).',
      none: 'A central não mandou resultados de teste.',
      passed: 'Dentro do limite',
      failed: 'Fora do limite',
      summary: (failed: number, total: number) =>
        failed === 0
          ? `${total} ${total === 1 ? 'teste' : 'testes'} dentro do limite da central`
          : `${failed} de ${total} ${total === 1 ? 'teste' : 'testes'} fora do limite da central`,
      value: (value: string, min: string, max: string) => `${value} (limite ${min} a ${max})`,
      noNumber: 'Unidade não reconhecida: o resultado vem só do limite da central.',
      test: (n: number) => `Teste ${Number(n)}`,
      unreadable: (n: number) =>
        `${Number(n)} ${Number(n) === 1 ? 'resposta veio' : 'respostas vieram'} fora do formato e não foram interpretadas.`,
      note: 'Fora do limite não é diagnóstico: mostre ao mecânico. Os testes zeram quando os códigos são apagados.',
      units: {
        none: '',
        rpm: 'rpm',
        'km/h': 'km/h',
        mV: 'mV',
        V: 'V',
        ms: 'ms',
        s: 's',
        ohm: 'Ω',
        celsius: '°C',
        degree: '°',
        count: 'vezes',
        km: 'km',
        'g/s': 'g/s',
        percent: '%',
      },
    },
    mid: (mid: number) => {
      const m = Number(mid);
      const bankSensor = (n: number) => {
        const bank = Math.floor((n - 1) / 4) + 1;
        const sensor = ((n - 1) % 4) + 1;
        const where =
          sensor === 1
            ? 'antes do catalisador'
            : sensor === 2
              ? 'depois do catalisador'
              : `sensor ${sensor}`;
        return `Sonda lambda ${where} (banco ${bank})`;
      };
      if (m >= 0x01 && m <= 0x10) return bankSensor(m);
      if (m >= 0x21 && m <= 0x24) return `Catalisador (banco ${m - 0x20})`;
      if (m >= 0x31 && m <= 0x34) return `EGR (banco ${m - 0x30})`;
      if (m >= 0x35 && m <= 0x38) return `Comando variável VVT (banco ${m - 0x34})`;
      if (m === 0x39) return 'EVAP: tampa do tanque';
      if (m >= 0x3a && m <= 0x3c) return 'EVAP: vazamento';
      if (m === 0x3d) return 'EVAP: purga';
      if (m === 0xa1) return 'Falha de ignição (geral)';
      if (m >= 0xa2 && m <= 0xa8) return `Falha de ignição, cilindro ${m - 0xa1}`;
      return `Teste ${Number.isFinite(m) ? m.toString(16).toUpperCase() : String(mid)}`;
    },
  },
  trip: {
    title: 'Medir consumo',
    introTitle: 'Quantos km por litro o seu carro faz?',
    intro:
      'O app lê a central durante a viagem e calcula quantos km o carro fez por litro. Enquanto mede, a tela não mostra números: o resultado aparece quando você encerrar.',
    estimate:
      'É uma estimativa (pode errar uns 15%). Para conferir, compare com uma medição de tanque cheio.',
    setup: 'Prenda o celular no suporte antes de sair. Não mexa no celular dirigindo.',
    fuelLabel: 'O que está no tanque',
    fuels: { GASOLINE: 'Gasolina', ETHANOL: 'Etanol' },
    diesel: 'Carro a diesel: o app ainda não estima consumo de diesel.',
    noDisplacement:
      'Se o carro não informar o fluxo de ar, o app precisa da motorização (ex.: 1.6) para estimar. Cadastre em Dados do carro.',
    noCar: 'Cadastre o carro na Garagem para guardar as medições.',
    start: 'Começar a medir',
    notConnected: 'Conecte o scanner para medir.',
    measuring: 'Medindo',
    measuringBody: 'Dirija normalmente. O resultado aparece quando você encerrar a viagem.',
    waiting: 'Esperando a primeira leitura…',
    stop: 'Encerrar viagem',
    resultTitle: 'Resultado da viagem',
    kmPerL: 'km/l',
    distance: 'Distância',
    fuelUsed: 'Combustível',
    duration: 'Tempo medido',
    km: (v: number) => `${Number(v).toFixed(1).replace('.', ',')} km`,
    liters: (v: number) => `${Number(v).toFixed(2).replace('.', ',')} L`,
    minutes: (v: number) => `${Math.max(1, Math.round(Number(v)))} min`,
    tooShort: 'Viagem curta demais para calcular km/l. Meça pelo menos 1 km.',
    noData: 'Não deu para medir: a central não mandou as leituras necessárias.',
    methodMaf: 'Calculado pelo fluxo de ar (MAF) da central.',
    methodMap: 'Estimado pela pressão e temperatura de admissão e pela cilindrada.',
    ends: {
      STOPPED: null,
      DISCONNECTED: 'A conexão com o scanner caiu: o resultado vai até esse ponto.',
      UNAVAILABLE: 'O scanner parou de responder: o resultado vai até esse ponto.',
      ENGINE_OFF: 'O motor ficou parado por 5 minutos e a medição foi encerrada sozinha.',
    },
    missed: (time: string) =>
      `Ficaram ${time} sem leitura completa, fora da conta. A distância real pode ser maior.`,
    again: 'Medir outra viagem',
    historyTitle: 'Viagens medidas',
    historyItem: (date: string, km: string, kmPerL: string) => `${date} · ${km} · ${kmPerL}`,
    simulated: 'simulado',
  },
  fuelups: {
    title: 'Abastecimentos',
    intro:
      'Registre cada abastecimento. Com dois tanques cheios, o app calcula o consumo real do seu carro (km/l) e quanto você gasta de combustível por km.',
    add: 'Registrar abastecimento',
    formTitle: 'Novo abastecimento',
    editTitle: 'Corrigir abastecimento',
    edit: 'Corrigir',
    needCar: 'Cadastre o carro na Garagem para registrar abastecimentos.',
    date: 'Data',
    km: 'Km do painel',
    kmHint: 'O número do hodômetro na hora de abastecer',
    kmLast: (km: string) => `O número do hodômetro agora. Último registro: ${km} km`,
    liters: 'Litros',
    price: 'Preço por litro',
    twoOfThree: 'Dos três (total, litros e preço), bastam os litros e um dos outros.',
    total: 'Total pago',
    fullTank: 'Encheu o tanque?',
    fullTankYes: 'Sim, até o automático',
    fullTankNo: 'Não, só uma parte',
    fullTankHint:
      'O consumo real só sai entre dois tanques cheios. Abastecimentos parciais no meio entram na conta.',
    fuel: 'Combustível',
    fuels: { GASOLINE: 'Gasolina', ETHANOL: 'Etanol', DIESEL: 'Diesel' },
    save: 'Salvar abastecimento',
    needKm: 'Informe o km do painel: sem ele não dá para calcular o consumo.',
    badLiters: 'Informe os litros (ex.: 40,5).',
    badTotal: 'Total inválido. Use, por exemplo, 200,00.',
    badPrice: 'Preço inválido. Use, por exemplo, 5,89.',
    needPrice: 'Informe o preço por litro ou o total pago.',
    summaryTitle: 'Seu consumo real',
    kmPerL: 'km/l real',
    costPerKm: 'Combustível por km',
    avgPrice: 'Preço médio do litro',
    totalFilled: 'Total abastecido',
    notEnough:
      'Ainda não dá para calcular: registre dois abastecimentos de tanque cheio com o km do painel.',
    costShort: 'O custo por km aparece depois de 500 km registrados entre tanques cheios.',
    dropTitle: 'O último tanque rendeu menos',
    dropBody: (last: string, usual: string, pct: string) =>
      `Fez ${last} km/l, ${pct}% abaixo da sua média recente de ${usual} km/l com o mesmo combustível.`,
    dropTips:
      'Mais trânsito, ar-condicionado ou um tanque que não encheu até o automático já explicam. Se repetir no próximo, confira a calibragem dos pneus e o filtro de ar, e faça uma verificação com o scanner.',
    byFuel: (fuel: string, kml: string) => `${fuel}: ${kml} km/l`,
    estimateCompare: (kml: string) => `Estimativa do scanner nas viagens: ${kml} km/l`,
    listTitle: 'Abastecimentos registrados',
    empty: 'Nenhum abastecimento registrado ainda.',
    item: (liters: string, money: string) => `${liters} L · ${money}`,
    itemKm: (km: string) => `${km} km`,
    partial: 'parcial',
    full: 'tanque cheio',
    interval: (kml: string, perKm: string) => `${kml} km/l · ${perKm}/km`,
    remove: 'Apagar',
    removeTitle: 'Apagar abastecimento?',
    removeBody: 'Ele também sai dos Gastos.',
    alsoInExpenses: 'Cada abastecimento também aparece em Gastos, como combustível.',
    adviceTitle: 'Etanol ou gasolina?',
    adviceIntro: 'Digite os preços do posto para saber qual compensa no seu carro.',
    ethanolPrice: 'Etanol (R$/litro)',
    gasolinePrice: 'Gasolina (R$/litro)',
    adviceEthanol: 'Compensa abastecer com etanol.',
    adviceGasoline: 'Compensa abastecer com gasolina.',
    adviceTie: 'Tanto faz: o custo por km fica praticamente igual.',
    adviceRatio: (ratio: string, limit: string) =>
      `O etanol está custando ${ratio}% da gasolina. No seu caso, compensa até ${limit}%.`,
    adviceReal: 'Calculado com o consumo real dos dois combustíveis no seu carro.',
    adviceRule:
      'Calculado pela referência de 70%. Registre tanques cheios dos dois combustíveis para usar o consumo real do seu carro.',
    adviceCost: (eth: string, gas: string) => `Por km: etanol ${eth}, gasolina ${gas}.`,
  },
  drives: {
    title: 'Diário de viagens',
    intro:
      'Com o scanner conectado e o app aberto, cada trajeto é registrado sozinho: distância, tempo, consumo estimado e estilo de direção. Nada aparece na tela com o carro andando; o resumo sai quando a viagem termina.',
    needCar: 'Cadastre o carro na Garagem para guardar as viagens.',
    status: {
      OFF: 'O diário está parado.',
      NOT_CONNECTED: 'Conecte o scanner para registrar as viagens.',
      WATCHING: 'Pronto: a viagem começa a ser registrada quando o carro andar.',
      WATCHING_MANUAL: 'Registro automático desligado. Toque em "Começar viagem" ao sair.',
      RECORDING: 'Viagem em andamento',
      RECORDING_BODY: 'Dirija normalmente. O resumo aparece quando você desligar o carro.',
    },
    startNow: 'Começar viagem agora',
    endNow: 'Encerrar viagem',
    saved: 'Viagem registrada',
    seeTrip: 'Ver a viagem',
    settingsTitle: 'Ajustes do diário',
    auto: 'Registrar sozinho quando o carro andar',
    autoHint: 'Funciona com o app aberto (pode ficar no suporte com a tela do diário ou do HUD).',
    gps: 'Guardar o traçado pelo GPS',
    gpsHint:
      'Usa a localização do celular só durante a viagem para desenhar o caminho. Fica só no celular, nunca é enviada.',
    gpsDenied: 'Sem permissão de localização: as viagens seguem sem o traçado.',
    gpsUnavailable:
      'Esta versão do app ainda não tem GPS. Instale a versão nova para usar o traçado.',
    clearRoutes: 'Apagar todos os traçados',
    clearRoutesTitle: 'Apagar os traçados?',
    clearRoutesBody: 'As viagens continuam no diário, só sem o desenho do caminho.',
    styleLink: 'Estilo de direção',
    styleLinkHint: 'Frenagens, arrancadas, rotação alta e marcha lenta',
    monthTitle: 'Neste mês',
    monthTrips: (n: number) => (n === 1 ? '1 viagem' : `${n} viagens`),
    listTitle: 'Viagens',
    empty: 'Nenhuma viagem registrada ainda.',
    hiddenWhileDriving: 'Os números aparecem quando a viagem terminar.',
    item: (km: string, time: string) => `${km} · ${time}`,
    km: (v: number) => `${Number(v).toFixed(1).replace('.', ',')} km`,
    duration: (ms: number) => {
      const min = Math.max(1, Math.round(ms / 60_000));
      return min < 60
        ? `${min} min`
        : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
    },
    kmPerL: (v: string) => `${v} km/l`,
    detailTitle: 'Viagem',
    distance: 'Distância',
    movingTime: 'Tempo andando',
    totalTime: 'Tempo total',
    idleTime: 'Parado com motor ligado',
    avgSpeed: 'Velocidade média',
    maxSpeed: 'Velocidade máxima',
    kmh: (v: number) => `${Math.round(v)} km/h`,
    fuelUsed: 'Combustível (estimado)',
    liters: (v: number) => `${Number(v).toFixed(2).replace('.', ',')} L`,
    consumption: 'Consumo (estimado)',
    noFuel: 'Sem estimativa de consumo nesta viagem (o carro não mandou as leituras necessárias).',
    fuelAssumed: 'Carro flex sem abastecimento registrado: a estimativa considerou gasolina.',
    missed: (time: string) =>
      `Ficaram ${time} sem leitura (outra tela usava o scanner ou ele não respondeu). A distância real pode ser maior.`,
    estimateNote:
      'Consumo estimado pela central (pode errar uns 15%). O real vem dos abastecimentos.',
    routeTitle: 'Caminho',
    routeStart: 'Saída',
    routeEnd: 'Chegada',
    noRoute: 'Sem traçado nesta viagem.',
    ends: {
      ENGINE_OFF: 'Terminou quando o motor desligou.',
      LONG_STOP: 'Terminou depois de 5 minutos parado.',
      DISCONNECTED: 'A conexão com o scanner caiu: a viagem vai até esse ponto.',
      STOPPED: 'Encerrada por você.',
      APP_CLOSED: 'O app foi fechado no meio: a viagem vai até o último ponto guardado.',
    },
    remove: 'Apagar viagem',
    removeTitle: 'Apagar esta viagem?',
    removeBody: 'Ela sai do diário e do estilo de direção.',
    simulated: 'Viagem simulada (demonstração).',
  },
  drivingStyle: {
    title: 'Estilo de direção',
    intro:
      'O app observa frenagens e arrancadas fortes, tempo em rotação alta e marcha lenta longa nas viagens do diário. Não é uma nota do carro nem do motorista: é um retrato para ajudar a gastar menos.',
    period: 'Últimos 30 dias',
    empty: 'Ainda não há viagens no diário para analisar.',
    ratings: {
      SMOOTH: 'Direção suave',
      MODERATE: 'Direção moderada',
      AGITATED: 'Direção agitada',
    },
    ratingBody: {
      SMOOTH: 'Poucos eventos bruscos. Continue assim: é o jeito que mais economiza.',
      MODERATE: 'Alguns eventos bruscos. Pequenos ajustes já reduzem o consumo.',
      AGITATED: 'Muitos eventos bruscos para a distância rodada. Dá para economizar bastante.',
    },
    hardBrakes: 'Frenagens fortes',
    hardAccels: 'Arrancadas fortes',
    highRpm: 'Tempo acima de 4.000 rpm',
    longIdles: 'Marchas lentas longas (mais de 2 min)',
    idleTime: 'Tempo parado com o motor ligado',
    idleFuel: (l: string) => `A marcha lenta gastou cerca de ${l} L (estimado).`,
    minutes: (ms: number) => `${Math.round(ms / 60_000)} min`,
    tipsTitle: 'Dicas para gastar menos',
    tips: {
      BRAKES:
        'Antecipe as paradas: tire o pé do acelerador mais cedo e deixe o carro desacelerar. Frear forte joga fora a energia que você pagou para acelerar.',
      ACCELS:
        'Acelere de forma progressiva. Arrancadas fortes podem gastar bem mais combustível no mesmo trecho.',
      RPM: 'Troque de marcha mais cedo (no automático, alivie o pé para ele subir a marcha). Rotação alta por muito tempo aumenta o consumo e o desgaste.',
      IDLE: 'Parado por mais de um ou dois minutos? Desligue o motor. Marcha lenta gasta combustível sem andar nada.',
    },
    noTips: 'Nenhum ponto de atenção nas viagens do período.',
    how: 'Como contamos: frenagem ou arrancada forte é variar 11 km/h ou mais em um segundo. Leituras com intervalo longo ficam de fora.',
    trips: (n: number, km: string) => `${n === 1 ? '1 viagem' : `${n} viagens`}, ${km}`,
  },
  performance: {
    title: 'Desempenho',
    intro:
      'Mede quanto tempo o carro leva de 0 a 100 km/h e na retomada de 60 a 100. Enquanto mede, a tela só diz "Medindo": o tempo aparece depois que o carro parar.',
    safety:
      'Meça só em local fechado e permitido, como uma pista. Respeite a lei e nunca mexa no celular dirigindo. Prenda o celular no suporte antes.',
    needCar: 'Cadastre o carro na Garagem para guardar as medições.',
    notConnected: 'Conecte o scanner para medir.',
    arm: 'Preparar medição (carro parado)',
    starting: 'Conferindo se o carro está parado…',
    needsStop: 'O carro está andando. Pare o carro e prepare de novo.',
    armed: 'Medindo',
    armedBody:
      'Pronto. Quando for seguro, acelere: o 0 a 100 conta a partir do carro parado; a retomada, quando você passar de 60 para 100. O tempo aparece quando o carro parar.',
    endRequested: 'Pare o carro para ver o resultado.',
    end: 'Encerrar medição',
    cancel: 'Cancelar',
    resultTitle: 'Resultado',
    noRuns:
      'Nenhuma medição completa. Para o 0 a 100, saia do carro parado e passe de 100 km/h sem tirar o pé.',
    ends: {
      NO_SPEED: 'O carro não informou a velocidade: não dá para medir.',
      DISCONNECTED: 'A conexão com o scanner caiu: o resultado vai até esse ponto.',
      TIMEOUT: 'A medição passou de 5 minutos e foi encerrada.',
    },
    kinds: { ZERO_100: '0 a 100 km/h', SIXTY_100: 'Retomada 60 a 100' },
    seconds: (s: number) => `${Number(s).toFixed(1).replace('.', ',')} s`,
    precision: (hz: string) =>
      `Precisão depende do scanner: ${hz} leituras por segundo nesta medição. Com menos de 4 por segundo, o tempo pode errar alguns décimos.`,
    again: 'Medir de novo',
    bestTitle: 'Seus melhores tempos',
    noBest: 'Nenhuma medição ainda.',
    historyTitle: 'Histórico',
    simulated: 'simulado',
    remove: 'Apagar',
    removeTitle: 'Apagar esta medição?',
    removeBody: 'Ela sai do histórico de desempenho.',
  },
  widget: {
    label: 'RaioX Motor',
    description: 'Próxima manutenção, último diagnóstico e alertas do seu carro',
    noCar: 'Toque para cadastrar o carro',
    lastCheck: 'Último diagnóstico',
    noCheck: 'Nenhuma verificação ainda',
    checkOk: (when: string) => `${when} · sem códigos de falha`,
    checkPartial: (when: string) => `${when} · leitura incompleta`,
    checkFaults: (when: string, n: number) =>
      `${when} · ${n === 1 ? '1 código de falha' : `${n} códigos de falha`}`,
    nextService: 'Próxima manutenção',
    noService: 'Nada vencendo',
    serviceOverdue: (item: string) => `${item}: vencida`,
    serviceKm: (item: string, km: string) => `${item}: em ${km} km`,
    serviceDays: (item: string, days: number) =>
      `${item}: em ${days === 1 ? '1 dia' : `${days} dias`}`,
    serviceSoon: (item: string) => `${item}: chegando`,
    documentOverdue: (name: string) => `${name}: data vencida`,
    documentToday: (name: string) => `${name}: vence hoje`,
    alerts: (n: number) => (n === 0 ? 'Nenhum alerta' : n === 1 ? '1 alerta' : `${n} alertas`),
    simulated: 'dados simulados',
    updated: (when: string) => `Atualizado ${when}`,
  },
  autoConnect: {
    title: 'Conectar sozinho',
    rowSubtitle: 'Liga no scanner ao abrir o app e faz a checagem',
    intro:
      'Quando você abre o app (ou volta para ele), o RaioX Motor procura o último scanner que você usou e conecta sem precisar tocar em nada. Com o carro ligado, ele já faz a checagem rápida.',
    enabled: 'Conectar sozinho ao abrir o app',
    quickCheck: 'Fazer a checagem rápida ao conectar',
    quickCheckHint:
      'É a mesma verificação do botão "Verificar meu carro": só lê a central, não muda nada no carro.',
    howTitle: 'Como funciona',
    how: [
      'Só conecta ao scanner que você já conectou antes. Nenhum aparelho novo é usado sem o seu toque.',
      'Se o scanner não responder (carro desligado), tenta de novo algumas vezes enquanto o app estiver aberto.',
      'Com o app fechado, nada é feito: o Android não deixa o app ligar o Bluetooth sozinho sem estar aberto.',
    ],
    savedScanner: (name: string) => `Scanner salvo: ${name}`,
    noSavedScanner: 'Nenhum scanner salvo ainda. Conecte uma vez pela tela de conexão.',
    connectOnce: 'Conectar agora',
    status: {
      SEARCHING: 'Procurando o scanner…',
      CONNECTING: (name: string) => `Conectando ao ${name}…`,
      CHECKING: 'Fazendo a checagem rápida…',
      CONNECTED: (name: string) => `Conectado sozinho ao ${name}`,
      WAITING: 'Scanner não encontrado. Tentando de novo daqui a pouco.',
      GAVE_UP: 'Scanner não encontrado. Ligue o carro e toque para tentar.',
      NO_SCANNER: 'Conecte o scanner uma vez e, nas próximas, o app conecta sozinho.',
    },
    checkMoving: 'Checagem rápida só com o carro parado. Quando parar, toque em Verificar.',
    checkOk: 'Checagem rápida: nenhum código de falha registrado.',
    checkFaults: (n: number) =>
      n === 1 ? 'Checagem rápida: 1 código de falha.' : `Checagem rápida: ${n} códigos de falha.`,
    checkPartial: 'A checagem não terminou: o resultado mostra o que deu para ler.',
    seeResult: 'Ver resultado',
    tryNow: 'Tentar agora',
  },
  analysis: {
    title: 'Análise do carro',
    tabsLabel: 'Parte do carro',
    tabs: { all: 'Geral', engine: 'Motor', battery: 'Bateria', faults: 'Falhas' },
    now: 'Agora, ao vivo',
    checkedAt: (when: string) => `Última verificação · ${when}`,
    never: 'Ainda não lido',
    emptyTitle: 'Nenhuma leitura deste carro ainda',
    emptyBody: 'Conecte o scanner e faça uma verificação para ver a análise aqui.',
    trendTitle: 'Nas últimas verificações',
    trendOne: 'Com mais uma verificação, o gráfico aparece aqui.',
    trendLabel: (n: number) => `Gráfico com ${n} verificações`,
    reference: 'Referência genérica, não é a do fabricante.',
    more: 'Outros dados',
    noMore: 'O carro não informou outros dados.',
    systems: 'Situação por sistema',
    live: 'Acompanhar ao vivo',
    liveHint: 'Gráfico em tempo real',
    xray: 'Ver no Raio-X',
    xrayHint: 'Onde fica no carro',
    batteryTest: 'Testar bateria e partida',
    batteryTestHint: 'Repouso, partida e carga',
    lastBatteryTest: (when: string) => `Último teste · ${when}`,
    faultsTitle: (n: number) => (n === 1 ? '1 código encontrado' : `${n} códigos encontrados`),
    noFaults: 'Nenhum código na última verificação',
    noFaultsNote: 'Isso não garante que o carro esteja sem defeito.',
    faultsUnknown: 'A última verificação não leu os códigos por completo',
    fullResult: 'Abrir o diagnóstico completo',
    fullResultHint: 'Códigos, luz da injeção e emissões',
    unknownCode: 'Código sem explicação no catálogo',
  },
  hud: {
    open: 'Modo HUD (para-brisa)',
    openHint: 'Números grandes e espelhados para refletir no vidro, à noite',
    title: 'Modo HUD',
    speed: 'km/h',
    rpm: 'rpm',
    coolant: '°C motor',
    noSpeed: 'Sem velocidade',
    notConnected: 'Conecte o scanner para usar o HUD.',
    offHint: 'Leitura parada. Toque para ver as opções.',
    mirror: 'Espelhar',
    mirrorOn: 'Espelhado (para o vidro)',
    mirrorOff: 'Normal (para ler no celular)',
    exit: 'Sair do HUD',
    tapHint: 'Toque na tela para ver as opções',
    setup:
      'Celular deitado no painel, tela para cima, perto do vidro. Funciona melhor à noite. Não mexa no celular dirigindo.',
  },
  liveAlerts: {
    custom: {
      above: (name: string, value: string, limit: string) =>
        `${name} acima do seu limite: ${value} (limite ${limit})`,
      below: (name: string, value: string, limit: string) =>
        `${name} abaixo do seu limite: ${value} (limite ${limit})`,
      body: 'Aviso que você configurou para este carro. Pare em local seguro antes de olhar o celular.',
    },
    rules: {
      title: 'Avisar quando',
      intro:
        'Escolha um limite e o Ao vivo avisa (com vibração) quando a leitura passar dele. Vale só para este carro.',
      above: 'Acima de',
      below: 'Abaixo de',
      hint: (unit: string) => `Em ${unit}. Deixe vazio para não avisar.`,
      save: 'Salvar aviso',
      remove: 'Tirar aviso',
      saved: 'Aviso salvo.',
      removed: 'Aviso removido.',
      invalid: 'Digite só números, como 100 ou 13,5.',
      inverted: '"Acima de" precisa ser maior que "Abaixo de".',
      empty: 'Preencha pelo menos um dos limites.',
      active: (text: string) => `Ativo: ${text}`,
      activeAbove: (v: string) => `acima de ${v}`,
      activeBelow: (v: string) => `abaixo de ${v}`,
    },
    OVERHEAT: {
      title: (v: number) => `Temperatura muito alta: ${Math.round(Number(v))} °C`,
      body: 'Acima de 112 °C, uma referência genérica (não do fabricante). Confira o marcador do painel. Quando for seguro, pare e desligue o motor; não abra o reservatório quente.',
    },
    NOT_CHARGING: {
      title: (v: number) =>
        `Tensão baixa com o motor ligado: ${Number(v).toFixed(1).replace('.', ',')} V`,
      body: 'Abaixo de 12,8 V com o motor funcionando. Pode indicar que a bateria não está sendo carregada; uma leitura só não confirma defeito de bateria ou alternador.',
    },
  },

  /** Nome dos arquivos compartilhados: sem acento nem espaço, para abrir em qualquer celular. */
  pdfNames: {
    diagnostic: 'raiox-motor-verificacao',
    purchase: 'raiox-motor-laudo',
    carRecord: 'raiox-motor-caderneta',
    repair: 'raiox-motor-conserto',
  },

  battery: {
    lostInCrank:
      'O scanner desligou durante a partida. Isso pode acontecer quando a tensão cai muito. Repita o teste e, se acontecer de novo, meça a bateria numa oficina.',
    title: 'Bateria e partida',
    intro:
      'Com o scanner conectado, o app mede a tensão da bateria em três momentos. O ideal é o carro estar parado há pelo menos uma hora.',
    needConnection: 'Conecte o scanner para medir.',
    connect: 'Conectar o scanner',
    step1Title: '1. Em repouso',
    step1Body: 'Motor desligado e ignição ligada (painel aceso). Faróis e rádio desligados.',
    measureResting: 'Medir em repouso',
    measuring: 'Medindo…',
    step2Title: '2. Na partida',
    step2Body:
      'Toque em "Começar" e dê a partida em até 3 segundos. Deixe o motor funcionando; o app mede por 10 segundos.',
    startCrank: 'Começar',
    crankNow: 'Dê a partida agora',
    crankHint: 'Medindo a queda de tensão e a carga do alternador…',
    resultTitle: 'Resultado',
    rows: {
      resting: 'Em repouso',
      crank: 'Menor tensão na partida',
      charging: 'Com o motor ligado',
    },
    notMeasured: 'Não medido',
    verdicts: {
      RESTING_OK: 'Carga boa para o repouso.',
      RESTING_LOW: 'Carga baixa. Rode mais ou carregue a bateria e meça de novo.',
      RESTING_VERY_LOW:
        'Muito baixa. A bateria pode não dar a partida; carregue ou leve para testar.',
      RESTING_ENGINE_ON:
        'Tensão de motor ligado. Desligue o motor, espere alguns minutos e meça de novo.',
      CRANK_OK: 'A bateria segurou bem a partida.',
      CRANK_LOW: 'Caiu bastante na partida. Fique de olho, principalmente em dias frios.',
      CRANK_WEAK:
        'Caiu demais na partida: sinal de bateria fraca. Vale um teste de carga numa loja de baterias.',
      CRANK_NOT_SEEN:
        'O app não percebeu a partida. Tente de novo e dê a partida logo depois de tocar em "Começar".',
      CHARGING_OK: 'O alternador está carregando na faixa usual.',
      CHARGING_LOW:
        'Carga abaixo do usual. Pode ser alternador, correia ou mau contato; peça uma conferência.',
      CHARGING_HIGH:
        'Carga acima do usual. Pode ser o regulador do alternador; peça uma conferência.',
      CHARGING_NOT_SEEN: 'Não deu para medir a carga: o motor não parecia funcionando no fim.',
    },
    unavailable:
      'Seu scanner não informou a tensão. Alguns modelos não têm essa medida. Nada foi lido como zero.',
    note: 'Medida pelo scanner: pode diferir uns 0,2 V de um multímetro. Não substitui o teste de carga de uma loja de baterias.',
    again: 'Medir de novo',
    lastTitle: 'Últimas medições',
    volts: (v: number) => `${Number(v).toFixed(1).replace('.', ',')} V`,
  },

  clearCodes: {
    title: 'Apagar luz da injeção',
    entry: 'Apagar luz da injeção',
    entryHint: 'Depois do conserto, apaga os códigos e a luz do motor.',
    needCheckTitle: 'Verifique o carro antes',
    needCheckBody:
      'Para apagar, o app precisa ler os códigos agora, com o scanner conectado. Assim você vê o que vai ser apagado.',
    needCheckAction: 'Verificar o carro',
    nothingTitle: 'Nada para apagar',
    nothingBody:
      'A última verificação não achou códigos guardados nem pendentes e a luz da injeção está apagada.',
    codesTitle: 'Vai ser apagado',
    freezeOffer:
      'O carro guarda os valores dos sensores no instante da falha, e apagar some com eles. Guarde uma cópia para mostrar ao mecânico.',
    freezeKeep: 'Guardar antes de apagar',
    freezeReading: 'Lendo...',
    freezeSaved: 'Cópia pronta. Depois de apagar, ela aparece na próxima verificação.',
    freezeKept: 'Guardada antes de apagar',
    permanentNote: (codes: string) =>
      `Permanentes (${codes}) não somem com este comando: a própria central apaga depois de confirmar o conserto, rodando alguns dias.`,
    beforeTitle: 'Antes de apagar',
    before: [
      'Apagar não conserta nada. Se o defeito continua, a luz acende de novo depois de alguns trajetos.',
      'Os autotestes do carro voltam a zero. Por alguns dias de uso ele aparece como "não pronto", o que é normal.',
      'Só a luz da injeção (motor) é apagada aqui. Airbag, ABS e outras luzes ficam em outros módulos e não são apagadas por esta tela.',
      'Anote ou compartilhe os códigos antes, se for levar a um mecânico.',
    ],
    checkIgnition: 'O motor está desligado, a ignição ligada e o freio de mão puxado',
    hybridTitle: 'Não disponível para este carro',
    hybridBody:
      'Pelo cadastro, o carro é híbrido, elétrico ou desliga o motor sozinho nas paradas. Nele, motor parado não quer dizer carro desligado, e o app não consegue confirmar que é seguro apagar. Procure uma oficina. Se o cadastro estiver errado, corrija na Garagem.',
    hybridAction: 'Ver a Garagem',
    checkUnderstand: 'Entendi que apagar não conserta o defeito',
    action: 'Apagar códigos',
    confirmTitle: 'Apagar os códigos do motor?',
    confirmBody:
      'A luz da injeção apaga e os autotestes voltam a zero. Isso fica registrado no histórico deste celular.',
    running: 'Conferindo motor desligado e apagando…',
    runningHint: 'Leva poucos segundos. Não desligue a ignição agora.',
    outcomes: {
      CLEARED: {
        title: 'Códigos apagados',
        body: 'A central confirmou. Verifique de novo para ver como ficou. Se a luz voltar nos próximos dias, o defeito continua.',
      },
      ENGINE_RUNNING: {
        title: 'Desligue o motor',
        body: 'O motor está ligado. Desligue, deixe só a ignição ligada (painel aceso) e tente de novo. Nada foi apagado.',
      },
      MOVING: {
        title: 'Pare o carro',
        body: 'O carro está andando. Estacione, desligue o motor e deixe só a ignição ligada. Nada foi apagado.',
      },
      ENGINE_STATE_UNKNOWN: {
        title: 'Não deu para confirmar que o motor está desligado',
        body: 'O carro não informou a rotação ou a velocidade. Por segurança o app não apagou nada. Desligue o motor, ligue só a ignição e tente de novo.',
      },
      CHARGING: {
        title: 'O carro parece ligado',
        body: 'A bateria está sendo carregada, como acontece com o motor ligado, num híbrido ou com o Start-Stop. Desligue o carro, espere um minuto, ligue só a ignição e tente de novo. Nada foi apagado.',
      },
      REFUSED: {
        title: 'O carro recusou',
        body: 'A central não aceitou apagar agora. Confira se o motor está desligado e a ignição ligada e tente de novo. Nada foi apagado.',
      },
      NO_REPLY: {
        title: 'Sem confirmação do carro',
        body: 'O pedido foi enviado, mas a central não confirmou. Verifique de novo para saber se os códigos sumiram.',
      },
      CANCELLED: {
        title: 'Cancelado',
        body: 'Nada foi enviado ao carro.',
      },
      CONNECTION_LOST: {
        title: 'O scanner desconectou',
        body: 'Não dá para saber se os códigos foram apagados. Conecte de novo e verifique.',
      },
    },
    checkAgain: 'Verificar de novo',
    tryAgain: 'Tentar de novo',
    back: 'Voltar',
    returnedTitle: 'Voltou depois de apagado',
    returned: (code: string, when: string, times: number) =>
      times === 1
        ? `${code}: apagado em ${when} e registrado de novo.`
        : `${code}: já apagado ${times} vezes, a última em ${when}, e registrado de novo.`,
    returnedHint:
      'Se nada foi consertado, o defeito continua. Apagar outra vez não resolve: mostre este código a um mecânico.',
    resultNote: (when: string) =>
      `Você apagou os códigos com este celular às ${when}. Os autotestes zerados são esperados.`,
    otherLightsTitle: 'Airbag, ABS e outras luzes',
    otherLightsBody:
      'Ficam em outros módulos do carro, com comandos de cada montadora. Estamos preparando para o Kia/Hyundai primeiro.',
  },

  purchase: {
    title: 'Comprar usado',
    manual: 'Vistoria manual',
    guide: 'Como funciona',
    collapse: 'Ocultar detalhes',
    expand: 'Ver detalhes',
    evidence: 'Evidências do laudo',
    aiPanel: 'Análise e conversa',
    review: 'Ver o laudo',
    draftLabel: 'Rascunho sem verificações. Complete uma etapa antes de emitir o laudo.',
    manualHint: 'Confira com o veículo parado. O que você pular fica pendente.',
    groups: ['Antes de ligar', 'Com o motor ligado', 'Estado do carro', 'Documentos e histórico'],
    progress: (n: number, total: number) => n + ' de ' + total,
    pendingCount: (n: number) => 'Pendentes: ' + n,
    skip: 'Pular por enquanto',
    previous: 'Anterior',
    nextQuestion: 'Próxima',
    finishGroup: 'Voltar às etapas',
    editCar: 'Dados do carro',
    manage: 'Trocar ou adicionar candidato',
    priceHint: 'Compare a mesma versão e o mesmo ano-modelo.',
    positivePrice: 'Informe um valor maior que zero.',
    usePrice: 'Avaliar um usado',
    useQuote: 'Avaliar este carro e gerar o laudo',
    usePriceHint: 'Vistoria guiada, scanner e laudo em PDF',
    askingShort: 'Preço pedido',
    referenceShort: 'Valor na tabela FIPE',
    fipeShort: 'FIPE',
    priceBelow: 'Abaixo',
    priceAbove: 'Acima',
    priceEmpty: 'Preencha os dois valores para ver a diferença.',
    askingEmpty: 'Digite o preço pedido para comparar com a tabela.',
    priceGap: {
      above: (percent: string) => `${percent} acima`,
      below: (percent: string) => `${percent} abaixo`,
    },
    priceGapValue: {
      above: (value: string) => `${value} a mais que a referência`,
      below: (value: string) => `${value} a menos que a referência`,
    },
    priceManualNote: 'O valor digitado entra no laudo como informado por você.',
    priceInReport: 'Este valor já está no laudo.',
    priceStep: 'Preço e FIPE',
    priceStepEmpty: 'Compare o pedido com a tabela',
    carStepEmpty: 'Marca, modelo, ano e placa',
    change: 'Trocar',
    start: 'Começar vistoria',
    continue: 'Continuar vistoria',
    countOf: (total: number) => `de ${total} itens conferidos`,
    groupDone: 'Concluído',
    catalogHint: 'Preenche marca, modelo, ano e versão',
    concerns: (n: number) => (n === 1 ? '1 ponto de atenção' : n + ' pontos de atenção'),
    noConcerns: 'Nenhum ponto de atenção até aqui',
    notStarted: 'Leva poucos minutos, com o carro na sua frente',
    whatItMeans: 'O que isso quer dizer',
    documentNote: 'A placa fica no aparelho. A consulta online exige autorização.',
    localOnly: 'Análise local · conversa online indisponível',
    done: 'Concluir',

    tile: 'Vou comprar um carro',
    tileHint: 'Laudo em PDF para levar na negociação',
    intro:
      'Avalie candidatos antes de fechar negócio, com checklist, inspeção eletrônica quando disponível e relatório.',
    notCautelar:
      'É um indicativo. Não substitui a vistoria cautelar nem a avaliação de um mecânico de confiança.',
    carHint:
      'Dados opcionais, guardados nesta avaliação. A placa fica no celular e não entra no relatório compartilhado.',
    candidates: 'Seus candidatos',
    unnamedCandidate: 'Carro em avaliação',
    newCandidate: 'Nova avaliação',
    deleteCandidate: 'Excluir este candidato',
    candidateLimit:
      'Limite de avaliações salvas atingido. Exclua uma avaliação para adicionar outra.',
    nickname: 'Apelido do candidato',
    plate: 'Placa (opcional)',
    badPlate: 'Confira o formato da placa brasileira.',
    version: 'Versão',
    fuel: 'Combustível',
    transmission: 'Câmbio',
    askingPrice: 'Preço pedido (R$)',
    badPrice: 'Informe o preço em reais, por exemplo 38.000,00.',
    notes: 'Observações técnicas',
    notesHint: 'Evite dados pessoais, documentos completos e informações de identificação.',
    historyTitle: 'Histórico e documentação',
    historyNotRequested: 'Histórico documental não consultado.',
    historyLookup: 'Consultar histórico pela placa',
    historyLookupTest: 'Consultar histórico (teste, sem cobrança)',
    historyPlateNeeded: 'Preencha a placa do carro acima para consultar o histórico.',
    historyConsent: (provider: string) =>
      `Autorizo enviar a placa ao fornecedor ${provider} só para esta consulta. O RaioX Motor não guarda a placa no servidor.`,
    historyTestBadge: 'Ambiente de teste: resultado fictício, não vale para este carro.',
    historyTestPlates:
      'No teste, use placas fictícias: TST0001 (limpa), TST0002 (financiamento), TST0003 (bloqueio judicial), TST0004 (débitos), TST0404 (não encontrada). Roubo, leilão e km vêm sempre com o mesmo exemplo no teste.',
    historySource: (provider: string, date: string) => `Fonte: ${provider} · consultado em ${date}`,
    historyIncomplete:
      'Parte das fontes não respondeu. Itens sem resposta aparecem como inconclusivos.',
    historyNotFound: 'O fornecedor não encontrou essa placa.',
    historyNoBalance: 'Sem saldo no fornecedor. Nenhuma consulta foi feita.',
    historyError: 'Não foi possível consultar o histórico agora.',
    historyLimit: 'Limite de consultas de hoje atingido.',
    historyDisabled:
      'A consulta automática de histórico está desligada nesta versão. Use as fontes oficiais abaixo.',
    historyScope:
      'O histórico mostra o que a fonte informa na data da consulta. "Nada consta" não garante que o carro nunca teve o problema. Para comprar, faça também a vistoria cautelar.',
    historyCategory: {
      IDENTITY: 'Dados do veículo',
      THEFT: 'Roubo ou furto',
      RESTRICTIONS: 'Financiamento e bloqueios',
      AUCTION: 'Leilão',
      ACCIDENT: 'Sinistro (seguradora)',
      RECALL: 'Recall',
      DEBTS: 'Débitos',
      MILEAGE: 'Histórico de quilometragem',
    },
    historyStatus: {
      FOUND: 'Consta apontamento',
      NO_RECORD_IN_SOURCE: 'Nada consta na fonte',
      NOT_INCLUDED: 'Não incluído nesta consulta',
      UNSUPPORTED: 'Não disponível',
      UNAVAILABLE: 'Fonte indisponível',
      INCONCLUSIVE: 'Inconclusivo',
      NOT_REQUESTED: 'Não consultado',
    },
    historyCodes: {
      FINANCEIRA: 'financiamento (gravame)',
      RENAJUD: 'bloqueio judicial (Renajud)',
      JUDICIAL: 'restrição judicial',
      ADMINISTRATIVA: 'restrição administrativa',
      TRIBUTARIA: 'restrição tributária',
      GUINCHO: 'remoção ou pátio',
      ROUBO_FURTO: 'roubo ou furto em aberto',
      ROUBO_FURTO_ENCERRADO: 'roubo ou furto já encerrado (recuperado)',
      KM_QUEDA: 'quilometragem caiu entre registros',
      COMUNICACAO_VENDA: 'comunicação de venda',
      OUTRA: 'outra restrição',
      IPVA: 'IPVA',
      LICENCIAMENTO: 'licenciamento',
      DPVAT: 'DPVAT',
      MULTA: 'multas',
      OUTRO: 'outros débitos',
    },
    historyKmCount: (n: number) => (n === 1 ? '1 registro de km' : `${n} registros de km`),
    historyAuctionCount: (n: number) =>
      n === 1 ? '1 registro de leilão' : `${n} registros de leilão`,
    officialTitle: 'Consultas oficiais grátis',
    officialTheft: 'Roubo ou furto',
    officialTheftHint: 'Consulta oficial do Sinesp',
    officialRecall: 'Recall',
    officialRecallHint: 'Consulta oficial da Senatran',
    fipeTitle: 'Valor de referência FIPE',
    fipeSearch: 'Procurar por marca e modelo',
    fipePlate: 'Placa',
    fipePlateSearch: 'Ver o valor pela placa',
    fipePlateNote:
      'A placa vai ao Consulta de Placa só para achar a versão. Nosso servidor não guarda.',
    fipePlateFound: (car: string, year: string) => `${car} · ${year}`,
    fipePlatePick: 'Qual é a versão do carro?',
    fipePlatePickFuel: 'Qual é o combustível na tabela?',
    /** Motivo do servidor → o que fazer. */
    fipePlateErrors: {
      PLATE_INVALID: 'Confira o formato da placa brasileira.',
      PLATE_LIMIT: 'As consultas por placa acabaram por enquanto. Procure por marca e modelo.',
      PLATE_NOT_FOUND: 'Não achamos essa placa. Confira as letras ou procure por marca e modelo.',
      PLATE_UNAVAILABLE: 'A busca por placa não respondeu agora. Procure por marca e modelo.',
      PLATE_NO_VERSION:
        'Achamos o carro, mas não a versão dele na tabela FIPE. Procure por marca e modelo.',
    },
    fipeLoading: 'Consultando a tabela…',
    fipeQuota: 'Limite de consultas da tabela atingido por hoje.',
    fipeMonth: (month: string) => `Tabela de ${month}`,
    fipeBack: 'Voltar um passo',
    fipeStage: { brands: 'Marca', models: 'Modelo e versão', years: 'Ano e combustível' },
    fipeSource: 'Fonte de terceiros: FipeAPI (Parallelum)',
    fipeLast: 'Consultado em',
    fipeCode: (code: string) => `Código FIPE ${code}`,
    fipeKnownCar: (name: string) => `Ver o valor do ${name}`,
    fipeChange: 'Procurar outra versão',
    fipeOtherCar: 'Este valor é de um carro diferente do que está nos dados da avaliação.',
    fipeUseOther: 'Usar e corrigir os dados do carro',
    fipeDeclared: (value: string) => `Valor na tabela FIPE informado pelo comprador: ${value}`,
    fipeNoStorage:
      'Referência apresentada apenas nesta consulta. Armazenamento ainda não autorizado.',
    fipeDifference: (value: string, percent: string) =>
      `Diferença para a referência: ${value} (${percent})`,
    fipeError: 'Não foi possível obter a referência FIPE agora.',
    fipeStale: 'Valor de um mês anterior. Consulte de novo para atualizar.',
    fipeCompetenceUnknown: 'Não foi possível confirmar se o mês da tabela é o atual.',
    fipeRelative: {
      above: 'Acima da referência',
      below: 'Abaixo da referência',
      equal: 'Igual à referência',
    },
    fipeMissing: 'Valor da tabela FIPE não consultado nesta avaliação.',
    officialFipe: 'Ver o valor no site da FIPE',
    officialFipeHint: 'Abre a consulta oficial no navegador',
    fipeLimit: 'O preço de referência não garante o valor de negociação ou a condição do carro.',
    catalogSelection: 'Escolher no catálogo',
    manualEntry: 'Preencher manualmente',
    inspectionConsent: 'Confirmo autorização do responsável e veículo parado, em condições seguras',
    inspectionAlert:
      'Sessão de pré-compra somente leitura. Para verificar outro veículo, finalize e desconecte.',
    endInspection: 'Encerrar inspeção e desconectar',
    inspectionBusy:
      'Encerre a sessão anterior ou a leitura em andamento antes de iniciar esta avaliação.',
    freezeFrameLoading: 'Consultando o quadro de dados da falha disponível na central…',
    freezeFrameFound: (code: string) => `Quadro de dados registrado para o código ${code}.`,
    freezeFrameUnavailable: 'Quadro da falha indisponível ou leitura não concluída.',
    electronicNotDone: 'Inspeção eletrônica não realizada.',
    electronicState: {
      NOT_PERFORMED: 'Não realizada',
      PARTIAL: 'Parcial',
      COMPLETED: 'Consultas planejadas concluídas',
    },
    noReadCodes: 'Códigos de falha não consultados.',
    localAiTitle: 'RaioX AI · análise local',
    aiQuestion: 'Quais pontos merecem atenção antes da compra e o que falta verificar?',
    aiPurchaseTitle: 'Conversar sobre este candidato',
    localAiHint:
      'Resumo de evidências observadas e informações declaradas. Veja os dados que ainda precisam ser conferidos.',
    sourceScanner: 'Leitura eletrônica',
    sourceBuyer: 'Informado pelo comprador',
    notApplicable: 'Não se aplica',
    declaredPrice: (price: string) => `Preço pedido declarado: ${price}`,
    reportWithoutCheck: 'Relatório parcial',
    declaredSummary:
      'Há verificações pendentes. O relatório contém somente as informações declaradas e os itens observados.',
    make: 'Marca',
    model: 'Modelo',
    year: 'Ano',
    odometer: 'Quilometragem no painel',
    odometerHint: 'Como aparece no painel, só números',
    badOdometer: 'Digite só números (até 9.999.999 km).',
    checksTitle: 'Confira antes e durante a partida',
    checksHint: 'Faça com o carro parado. Se não deu para conferir, deixe em branco.',
    checks: {
      BULB_CHECK: {
        question:
          'Com a chave ligada e o motor ainda desligado, a luz da injeção acendeu no painel?',
        good: 'Acendeu',
        bad: 'Não acendeu',
        finding:
          'A luz da injeção não acendeu no teste da chave. A lâmpada pode estar queimada ou ter sido desligada, e aí uma falha não aparece no painel.',
        findingMilOff:
          'A luz da injeção não acendeu no teste da chave, e a central diz que está apagada. Peça a conferência do painel e do circuito da luz.',
      },
      COLD_START: {
        question: 'O motor estava frio quando você chegou (capô frio)?',
        good: 'Estava frio',
        bad: 'Já estava quente',
        finding:
          'O motor já estava quente na sua chegada. A partida a frio ainda precisa ser avaliada em condições adequadas.',
      },
      OTHER_LIGHTS: {
        question:
          'Depois de ligar o motor, alguma outra luz de alerta ficou acesa (ABS, airbag, óleo, bateria, temperatura)?',
        good: 'Nenhuma',
        bad: 'Ficou acesa',
        finding:
          'Outra luz de alerta ficou acesa no painel. O scanner genérico não lê ABS, airbag nem câmbio: peça a avaliação de um mecânico.',
      },
      SMOKE: {
        question: 'Saiu fumaça azulada, branca ou preta do escapamento depois de aquecer?',
        good: 'Não saiu',
        bad: 'Saiu fumaça',
        finding:
          'Saiu fumaça do escapamento depois de aquecer. Pode indicar consumo de óleo, mistura de água ou excesso de combustível.',
      },
      NOISE: {
        question: 'Ouviu batidas, chiados ou barulho metálico no motor?',
        good: 'Não ouvi',
        bad: 'Ouvi barulho',
        finding: 'Você ouviu barulho estranho no motor. Vale levar a um mecânico antes de fechar.',
      },
      LEAKS: {
        question: 'Viu vazamento de óleo, água ou fluido embaixo do carro ou no motor?',
        good: 'Não vi',
        bad: 'Vi vazamento',
        finding: 'Você viu vazamento. Peça para um mecânico identificar de onde vem.',
      },
      CAUTELAR: {
        question: 'O vendedor aceita fazer a vistoria cautelar (ou já mostrou uma recente)?',
        good: 'Aceita ou mostrou',
        bad: 'Não aceita',
        finding:
          'O vendedor não aceita a vistoria cautelar. Ela confere chassi, motor e histórico de leilão ou sinistro, que o scanner não vê.',
      },
      RECALL: {
        question: 'Você consultou recalls pendentes no site da Senatran?',
        good: 'Consultei',
        bad: 'Não consultei',
        finding:
          'Recalls não consultados. O site da Senatran mostra os recalls pendentes pela placa ou pelo chassi.',
      },
      DOCUMENTS: {
        question: 'Os documentos e a identificação apresentados correspondem ao carro?',
        good: 'Correspondem',
        bad: 'Há divergência',
        finding:
          'Há divergência documental declarada. Confirme os dados em fontes oficiais e com vistoria independente.',
      },
      BODY: {
        question: 'Observou sinais importantes na pintura, alinhamento ou vidros?',
        good: 'Sem alteração aparente',
        bad: 'Ponto de atenção',
        finding:
          'Há alteração visual declarada. Solicite uma inspeção profissional da estrutura e da carroceria.',
      },
      TIRES: {
        question: 'Os pneus apresentam desgaste ou danos aparentes?',
        good: 'Sem alteração aparente',
        bad: 'Ponto de atenção',
        finding:
          'Há desgaste ou dano aparente declarado nos pneus. Solicite verificação profissional.',
      },
      MAINTENANCE: {
        question: 'O vendedor mostrou comprovantes de revisões e serviços?',
        good: 'Mostrou',
        bad: 'Não mostrou',
        finding:
          'Comprovantes de manutenção não apresentados. Peça registros e avaliação independente.',
      },
      RESET_CONTEXT: {
        question: 'O vendedor informou troca de bateria, reparo ou reinício recente?',
        good: 'Não informou',
        bad: 'Informou',
        finding:
          'Foi declarada troca de bateria, reparo ou reinício recente. Considere o contexto ao interpretar contadores e autotestes.',
      },
    },
    checkTitle: 'Verificação com o scanner',
    checkNone:
      'Ainda não há verificação deste carro no laudo. Conecte o scanner no carro avaliado e toque abaixo.',
    useCheck: (when: string) => `Usar a verificação de ${when} neste laudo`,
    checkUsing: (when: string) => `Usando a verificação de ${when}.`,
    runCheck: 'Verificar este carro agora',
    runAgain: 'Verificar de novo',
    generate: 'Gerar laudo em PDF',
    generating: 'Gerando o PDF…',
    shareText: 'Compartilhar como texto',
    needCheck:
      'Faça a leitura ou escolha avaliação documental/integrada para gerar um relatório parcial.',
    pdfUnavailable:
      'Esta versão do app ainda não gera PDF. O laudo foi compartilhado como texto. Atualize o app para ter o PDF.',
    pdfFailed: 'Não foi possível gerar o PDF agora. Tente de novo ou compartilhe como texto.',
    restart: 'Nova avaliação',
    backToReport: 'Voltar ao laudo de compra',
    restartTitle: 'Excluir esta avaliação?',
    restartBody: 'Os dados e respostas deste candidato serão removidos do celular.',
    // Laudo (tela, texto e PDF)
    reportTitle: 'Laudo de compra (indicativo)',
    reportFile: 'laudo-raiox-motor',
    generatedAt: (when: string) => `Gerado em ${when}`,
    checkAt: (when: string) => `Verificação com o scanner em ${when}`,
    carUnknown: 'Carro não informado',
    odometerValue: (km: string) => `${km} km no painel (informado pelo comprador)`,
    simulated:
      'DADOS SIMULADOS: nenhum carro de verdade foi lido. Este laudo serve só para demonstração.',
    summaryTitle: 'Resumo',
    reviewTitle: 'Laudo de compra',
    priceMissing: 'Preço e FIPE ainda não comparados',
    summary: (serious: number, attention: number) =>
      serious + attention === 0
        ? 'Nenhum ponto de atenção nas leituras e conferências feitas. Isso não garante o estado do carro.'
        : [
            serious > 0
              ? `${serious} ${serious === 1 ? 'ponto importante' : 'pontos importantes'}`
              : '',
            attention > 0
              ? `${attention} ${attention === 1 ? 'ponto de atenção' : 'pontos de atenção'}`
              : '',
          ]
            .filter(Boolean)
            .join(' e ') + '. Veja abaixo antes de negociar.',
    findingsTitle: 'O que encontramos',
    tones: { serious: 'Importante', attention: 'Atenção', info: 'Para saber' },
    findings: {
      clearedByApp: (when: string) =>
        `Os códigos foram apagados com este celular durante a avaliação (${when}). Esta verificação não mostra o que estava gravado antes: considere o que foi lido antes de apagar.`,
      panelLight: (title: string) =>
        `${title} no painel. O scanner não lê esse sistema: peça para uma oficina conferir antes de fechar negócio.`,
      milOn:
        'A central informou luz de injeção acesa. Solicite avaliação profissional antes de decidir sobre a compra.',
      milUnknown: 'Não foi possível saber se a luz da injeção está acesa.',
      permanent: (code: string, title: string | null) =>
        `${code}${title ? ` (${title})` : ''}: código permanente. A central ainda não confirmou que o defeito foi resolvido, e ele não some quando alguém zera a memória de falhas.`,
      stored: (code: string, title: string | null) =>
        `${code}${title ? ` (${title})` : ''}: falha confirmada pela central.`,
      pending: (code: string, title: string | null) =>
        `${code}${title ? ` (${title})` : ''}: falha em observação (apareceu, mas ainda não foi confirmada).`,
      readinessUnknown:
        'Os autotestes da central não foram lidos. A prontidão permanece desconhecida.',
      readinessPending: (incomplete: number) =>
        `${incomplete} autotestes suportados ainda não terminaram. As condições necessárias podem não ter sido atendidas, inclusive após manutenção ou reinício. Solicite nova verificação e avaliação profissional.`,
      counterObserved: (since: string) =>
        `Contadores desde a limpeza da memória de falhas informados pela central: ${since}. O significado depende do veículo e do contexto de manutenção.`,
      odometerMismatch: (counted: string, odometer: string) =>
        `A central do motor contou ${counted}, mais que os ${odometer} km informados do painel. O painel ou a central podem ter sido trocados ou alterados: peça uma explicação e uma vistoria antes de fechar negócio.`,
      incomplete: (what: string) => `Não foi possível ler: ${what}. O laudo fica incompleto.`,
      interrupted: 'A verificação não chegou ao fim. O laudo fica incompleto.',
      distanceWithMil: (km: string) =>
        `O carro rodou ${km} com a luz da injeção acesa desde a última vez que a memória de falhas foi zerada.`,
    },
    codesTitle: 'Códigos de falha',
    noCodes: 'Nenhum código lido nas consultas que responderam.',
    readinessTitle: 'Autotestes da central',
    systemsTitle: 'Mapa dos sistemas',
    systemsHint: 'O scanner consulta o motor. Sem falha registrada não quer dizer sem defeito.',
    openXray: 'Ver este carro no Raio-X',
    readingsTitle: 'Leituras no momento da verificação',
    checksReportTitle: 'Conferido pelo comprador',
    checksReportHint: 'Respostas informadas por quem fez a avaliação, não lidas pelo scanner.',
    notChecked: 'Não conferido',
    scope:
      'Leitura genérica OBD2 do motor e das emissões. ABS, airbag, câmbio, quilometragem gravada nos módulos e histórico de leilão ou sinistro não foram consultados.',
    disclaimer:
      'Este laudo é um indicativo feito com um scanner OBD2 genérico e com o que o comprador conferiu. Não diz que o carro está bom ou seguro e não substitui a vistoria cautelar nem a avaliação de um mecânico de confiança.',
    disclaimerNoScanner:
      'Este laudo é um indicativo feito só com o que o comprador conferiu, sem scanner. Não diz que o carro está bom ou seguro e não substitui a vistoria cautelar nem a avaliação de um mecânico de confiança.',
    footer: (id: string) => `RaioX Motor · verificação ${id}`,
    km: (km: string, saturated: boolean) => (saturated ? `${km} km ou mais` : `${km} km`),
    engineTime: (hours: number, minutes: number, saturated: boolean) =>
      `${hours > 0 ? `${hours} h ` : ''}${minutes} min de motor ligado${saturated ? ' ou mais' : ''}`,
  },

  garage: {
    title: 'Meu carro',
    choose: 'Escolha o carro',
    addAnother: 'Adicionar outro carro',
    addTitle: 'Novo carro',
    odometerNew: 'Atualizar quilometragem',
    full: (max: number) => `A garagem tem no máximo ${max} carros.`,
    odometerTitle: 'Quilometragem atual',
    odometerHint: 'Como aparece no painel. O scanner genérico não lê o hodômetro.',
    odometerSave: 'Salvar quilometragem',
    odometerAt: (km: string, when: string) => `${km} km, informado em ${when}`,
    odometerNone: 'Ainda não informada',
    odometerEstimate: (driven: string, km: string) =>
      `Pelo diário de viagens, você rodou pelo menos ${driven} km desde então. O painel deve mostrar cerca de ${km} km ou mais. Confira antes de salvar.`,
    odometerUseEstimate: (km: string) => `Preencher com ${km} km`,
    odometerUpdate: 'Atualizar quilometragem',
    badOdometer: 'Digite só números (até 9.999.999 km).',
    maintenanceCard: 'Manutenção',
    maintenanceSummary: (overdue: number, soon: number, unknown: number) =>
      overdue + soon === 0
        ? unknown > 0
          ? `Nada vencido. ${unknown} ${unknown === 1 ? 'item sem a última troca registrada' : 'itens sem a última troca registrada'}.`
          : 'Nada vencido nem perto de vencer.'
        : [
            overdue > 0 ? `${overdue} ${overdue === 1 ? 'vencido' : 'vencidos'}` : '',
            soon > 0 ? `${soon} perto de vencer` : '',
          ]
            .filter(Boolean)
            .join(' e ') + '.',
    expensesCard: 'Gastos',
    expensesMonth: (total: string) => `Neste mês: ${total}`,
  },

  maintenance: {
    title: 'Manutenção',
    intro:
      'Registre a última troca de cada item e a quilometragem atual. O app avisa o que está perto de vencer.',
    genericWarning:
      'Os intervalos sugeridos são genéricos, não do seu modelo. Ajuste cada um pelo manual do carro.',
    needCar: 'Cadastre um carro em Meu carro para acompanhar a manutenção.',
    needOdometer: 'Informe a quilometragem atual em Meu carro para o app contar os km.',
    headOk: 'Tudo em dia',
    headEmpty: 'Nada registrado ainda',
    headSoon: (n: number) => (n === 1 ? '1 item perto de vencer' : `${n} itens perto de vencer`),
    headOverdue: (n: number) => (n === 1 ? '1 item vencido' : `${n} itens vencidos`),
    status: {
      OK: 'Em dia',
      SOON: 'Perto de vencer',
      OVERDUE: 'Vencido',
      UNKNOWN: 'Sem registro',
    },
    items: {
      OIL: { name: 'Óleo e filtro de óleo' },
      AIR_FILTER: { name: 'Filtro de ar do motor' },
      CABIN_FILTER: { name: 'Filtro de ar-condicionado' },
      SPARK_PLUGS: { name: 'Velas de ignição' },
      BRAKE_FLUID: { name: 'Fluido de freio' },
      COOLANT: { name: 'Líquido de arrefecimento' },
      TIMING_BELT: { name: 'Correia dentada' },
      TIRE_ROTATION: { name: 'Rodízio e calibragem dos pneus' },
      BATTERY: { name: 'Teste da bateria' },
    },
    interval: (km: string | null, months: number | null) => {
      const period = months ? `${months} ${months === 1 ? 'mês' : 'meses'}` : '';
      if (km) return period ? `a cada ${km} km ou ${period}` : `a cada ${km} km`;
      return period ? `a cada ${period}` : 'sem intervalo';
    },
    intervalGeneric: 'sugestão genérica',
    intervalCustom: 'ajustado por você',
    last: (when: string, km: string | null) =>
      km ? `Última: ${when}, com ${km} km` : `Última: ${when}`,
    lastNone: 'Última troca não registrada',
    logLine: (when: string, km: string | null) => (km ? `${when}, com ${km} km` : when),
    due: (parts: string) => `Vence ${parts}`,
    dueKm: (km: string) => `aos ${km} km`,
    dueDate: (when: string) => `em ${when}`,
    remainingKm: (km: string) => `faltam ${km} km`,
    passedKm: (km: string) => `passou ${km} km`,
    remainingDays: (days: number) =>
      days === 0 ? 'vence hoje' : days === 1 ? 'falta 1 dia' : `faltam ${days} dias`,
    passedDays: (days: number) => (days === 1 ? 'passou 1 dia' : `passou ${days} dias`),
    editTitle: (name: string) => name,
    intervalTitle: 'Intervalo',
    intervalKm: 'Km',
    intervalMonths: 'Meses',
    intervalHint: 'Deixe em branco o que não se aplica. O que vencer primeiro vale.',
    intervalSave: 'Salvar intervalo',
    intervalReset: 'Voltar à sugestão genérica',
    badInterval: 'Use números inteiros: até 200.000 km e 120 meses.',
    recordTitle: 'Registrar troca feita',
    recordDate: 'Data',
    recordDateHint: 'dd/mm/aaaa',
    recordKm: 'Km no painel',
    recordCost: 'Valor gasto (opcional)',
    recordCostHint: 'Entra também em Gastos, como manutenção',
    recordNote: 'Observação (opcional)',
    recordSave: 'Registrar',
    badDate: 'Use uma data válida, até hoje (dd/mm/aaaa).',
    badCost: 'Valor inválido. Ex.: 189,90',
    recorded: 'Troca registrada.',
    recordedStatus: (status: string) => `Troca registrada. Situação agora: ${status}.`,
    hideTitle: 'Meu carro não tem este item',
    hideBody: 'Ex.: motor com corrente de comando não tem correia dentada. Confira no manual.',
    hide: 'Não acompanhar este item',
    unhide: 'Voltar a acompanhar',
    hiddenNotice: 'Este item não é acompanhado neste carro: sem avisos e fora da lista.',
    hiddenTitle: 'Itens não acompanhados',
    historyTitle: 'Trocas registradas',
    historyEmpty: 'Nenhuma troca registrada ainda.',
    removeLog: 'Remover',
    removeLogTitle: 'Remover este registro?',
    removeLogBody: 'O registro sai do histórico. O gasto lançado em Gastos continua lá.',
    remindersTitle: 'Avisos no celular',
    remindersBody:
      'Um aviso às 9h, alguns dias antes de cada item vencer. Para os itens por km, o app calcula pelo seu ritmo de uso: mantenha a quilometragem atualizada.',
    remindersOn: 'Avisos ligados',
    remindersOff: 'Ligar avisos',
    remindersTurnOff: 'Desligar avisos',
    remindersBlocked:
      'Os avisos estão ligados aqui, mas o Android está bloqueando as notificações do app. Nenhum aviso vai chegar.',
    remindersAllow: 'Liberar notificações',
    remindersDenied:
      'O Android não deu permissão para avisos. Libere nas configurações do celular, em Apps > RaioX Motor > Notificações.',
    remindersUnavailable: 'Esta versão do app ainda não tem avisos. Atualize o app.',
    channelName: 'Manutenção',
    reminderTitle: (item: string, days: number) =>
      `${item}: ${days <= 0 ? 'vence hoje' : days === 1 ? 'vence amanhã' : `vence em ${days} dias`}`,
    reminderBody: 'Toque para ver o que fazer.',
    reminderUsageTitle: (item: string) => `${item}: deve vencer em breve`,
    reminderUsageBody: 'Previsão pelo seu ritmo de uso. Confira a quilometragem no painel.',
    forecast: (when: string) => `Pelo seu ritmo de uso, deve vencer por volta de ${when}`,
    forecastNow: 'Pelo seu ritmo de uso, já pode ter vencido. Confira a quilometragem no painel.',
  },

  documents: {
    title: 'Vencimentos',
    tapToSet: 'Toque para informar a data',
    intro:
      'Anote quando vence cada um e o app avisa antes. Só a data fica no celular: nada de placa ou número de documento.',
    needCar: 'Cadastre um carro em Meu carro para anotar os vencimentos.',
    items: { IPVA: 'IPVA', LICENSING: 'Licenciamento', INSURANCE: 'Seguro' },
    notInformed: 'Sem data',
    dueDate: (name: string) => `Vencimento: ${name}`,
    badDate: 'Use uma data válida (dd/mm/aaaa).',
    save: 'Salvar data',
    change: 'Mudar data',
    remove: 'Não acompanhar',
    renew: (when: string) => `Resolvido. Próximo: ${when}`,
    remindersBody:
      'Um aviso às 9h alguns dias antes e outro no dia do vencimento. Vale também para a manutenção.',
  },

  odometerCheck: {
    question: (km: string, other: string, when: string) =>
      `${km} km está certo? Em ${when} o registro era ${other} km. Confira o painel e corrija, ou toque de novo para salvar assim.`,
    saveAnyway: 'Salvar assim mesmo',
  },

  carRecord: {
    title: 'Caderneta do carro',
    body: 'Um PDF com os serviços anotados e as verificações feitas, para levar à oficina ou mostrar na venda. Os valores pagos não entram.',
    share: 'Gerar PDF',
    busy: 'Gerando…',
    generated: (when: string) => `Gerada em ${when}`,
    odometer: (km: string, when: string) => `${km} km em ${when}`,
    servicesTitle: 'Serviços e peças',
    noServices: 'Nenhum serviço anotado.',
    checksTitle: 'Verificações com o scanner',
    noChecks: 'Nenhuma verificação guardada.',
    codes: (codes: string) => `Códigos encontrados: ${codes}`,
    noCodes: 'Leitura completa, sem códigos de falha nesse dia',
    incomplete: 'Leitura incompleta',
    disclaimer:
      'Serviços e quilometragem foram anotados pelo dono no RaioX Motor e não foram conferidos por oficina. As verificações mostram só o que o carro respondeu ao scanner no dia. Este documento não é laudo nem garantia.',
  },

  expenses: {
    title: 'Gastos',
    intro: 'Anote o que gasta com o carro. Fica só no celular.',
    needCar: 'Cadastre um carro em Meu carro para anotar gastos.',
    month: 'Este mês',
    year: 'Este ano',
    total: 'Total',
    costPerKm: 'Custo por km',
    costPerKmNone: (minKm: string) =>
      `Aparece quando os gastos com km informado cobrirem pelo menos ${minKm} km rodados`,
    consumption: 'Consumo médio',
    consumptionValue: (kml: string) => `${kml} km/l`,
    consumptionNone: 'Registre dois abastecimentos de tanque cheio com km',
    consumptionHint: 'Calculado com todos os abastecimentos de tanque cheio com km.',
    period: 'Período',
    needCategory: 'Escolha o tipo do gasto.',
    fullTankHint: 'O consumo é calculado entre dois tanques cheios.',
    categories: {
      FUEL: 'Combustível',
      MAINTENANCE: 'Manutenção',
      PARTS: 'Peças',
      INSURANCE: 'Seguro',
      TAXES: 'IPVA e licenciamento',
      PARKING: 'Estacionamento e pedágio',
      WASH: 'Lavagem',
      OTHER: 'Outros',
    },
    categoriesShort: {
      FUEL: 'Combustível',
      MAINTENANCE: 'Manutenção',
      PARTS: 'Peças',
      INSURANCE: 'Seguro',
      TAXES: 'IPVA e taxas',
      PARKING: 'Pedágio e vaga',
      WASH: 'Lavagem',
      OTHER: 'Outros',
    },
    amountShort: 'Valor',
    add: 'Adicionar gasto',
    empty: 'Nenhum gasto anotado ainda.',
    listTitle: 'Lançamentos',
    formTitle: 'Novo gasto',
    editTitle: 'Corrigir gasto',
    edit: 'Corrigir',
    category: 'Tipo',
    amount: 'Valor (R$)',
    amountHint: 'Ex.: 189,90',
    date: 'Data',
    km: 'Km no painel (opcional)',
    kmHint: 'Ajuda a calcular o custo por km e o consumo',
    liters: 'Litros',
    litersHint: 'Ex.: 40,5',
    fullTank: 'Encheu o tanque?',
    fullTankYes: 'Sim, tanque cheio',
    fullTankNo: 'Não',
    fullTankTag: 'tanque cheio',
    note: 'Observação (opcional)',
    save: 'Salvar gasto',
    badAmount: 'Valor inválido. Ex.: 189,90',
    badLiters: 'Litros inválidos. Ex.: 40,5',
    badKm: 'Km inválido: só números.',
    remove: 'Remover',
    removeTitle: 'Remover este gasto?',
    removeBody: 'O gasto sai do celular.',
    item: (category: string, when: string) => `${category} · ${when}`,
    itemDetail: (...parts: string[]) => parts.filter(Boolean).join(' · '),
    litersValue: (l: string) => `${l} L`,
    kmValue: (km: string) => `${km} km`,
  },

  notFound: {
    title: 'Tela não encontrada',
    body: 'Este atalho não existe mais nesta versão do app.',
    home: 'Ir para o Início',
  },
  crash: {
    title: 'Esta tela parou de funcionar',
    body: 'Foi um defeito do app, não do seu carro. Seus registros continuam guardados neste celular.',
    driving: 'Se você estiver dirigindo, deixe para depois.',
    retry: 'Tentar de novo',
    share: 'Enviar detalhes do erro',
  },

  backup: {
    title: 'Cópia de segurança',
    saveTitle: 'Guardar uma cópia',
    saveBody:
      'Seus registros ficam só neste celular. Se você trocar de aparelho ou desinstalar o app, eles se perdem. Guarde o arquivo no Google Drive, no e-mail ou onde preferir.',
    save: 'Guardar cópia',
    saveFailed: 'Não deu para criar o arquivo. Tente de novo.',
    historyFailed:
      'Não deu para ler as verificações agora, e a cópia sairia sem elas. Tente de novo em alguns segundos.',
    restoreFailed:
      'Não deu para gravar as verificações da cópia. Seus registros continuam como estavam. Libere espaço no celular e tente de novo.',
    restoreTitle: 'Restaurar',
    restoreBody:
      'Escolha o arquivo da cópia. Antes de trocar qualquer coisa, o app mostra o que tem nele.',
    choose: 'Escolher arquivo',
    chooseOther: 'Escolher outro arquivo',
    found: (when: string) => `Cópia de ${when}`,
    cars: (n: number) => (n === 1 ? '1 carro' : `${n} carros`),
    checks: (n: number) => (n === 1 ? '1 verificação' : `${n} verificações`),
    expenses: (n: number) => (n === 1 ? '1 gasto' : `${n} gastos`),
    restore: 'Restaurar esta cópia',
    restoreAction: 'Restaurar',
    undoAction: 'Desfazer',
    confirmTitle: 'Restaurar a cópia?',
    confirmBody: (date: string) =>
      `Carros, manutenções, gastos, viagens e ajustes voltam a ser os de ${date}. O que você registrou depois sai da tela, mas dá para desfazer aqui. As verificações da cópia se somam às atuais.`,
    undo: (date: string) => `Desfazer a restauração de ${date}`,
    undoTitle: 'Desfazer a restauração?',
    undoBody:
      'Voltam os registros de antes da restauração. O que você anotou depois dela se perde. As verificações trazidas pela cópia continuam no histórico.',
    inUse:
      'O scanner está em uso agora (viagem, medição ou monitoramento). Encerre a conexão e tente de novo.',
    reopen: 'Pronto. Feche o app por completo e abra de novo para ver os dados.',
    problems: {
      NOT_A_BACKUP: 'Este arquivo não é uma cópia do RaioX Motor.',
      NEWER_VERSION: 'Esta cópia foi feita numa versão mais nova do app. Atualize e tente de novo.',
      TOO_BIG: 'O arquivo é grande demais para ser uma cópia do RaioX Motor.',
      UNREADABLE: 'Não deu para abrir o arquivo.',
    },
    noPassword: 'O arquivo não tem senha. Quem tiver acesso a ele consegue ler os registros.',
    contentsTitle: 'O que vai no arquivo',
    contents: [
      'Vai: carros, manutenções, gastos, abastecimentos, verificações, viagens, medições e ajustes.',
      'Não vai: o traçado das viagens no mapa, as avaliações de carros à venda, as conversas com a RaioX AI e o scanner salvo.',
    ],
  },

  safety: {
    title: 'Segurança do scanner',
    nowTitle: 'Agora',
    connection: 'Conexão',
    connected: (name: string) => `Conectado: ${name}`,
    notConnected: 'Nenhum scanner conectado',
    car: 'Carro',
    power: {
      MOVING: 'Andando',
      ENGINE_ON: 'Motor ligado',
      READY_TO_DRIVE: 'Motor parado, mas o carro parece ligado (bateria carregando)',
      ENGINE_OFF: 'Ignição ligada, motor desligado',
      UNKNOWN: 'O carro não informou o suficiente para dizer',
    },
    voltage: 'Tensão na tomada do scanner',
    volts: (v: number) => `${Number(v).toFixed(1).replace('.', ',')} V`,
    noVoltage: 'Este scanner não informou a tensão',
    checkedAt: (time: string) => `Lido às ${time}`,
    check: 'Conferir agora',
    checking: 'Conferindo…',
    checkFailed: 'Não deu para ler agora. Tente de novo em alguns segundos.',
    end: 'Encerrar conexão agora',
    connect: 'Conectar ao scanner',
    parkedTitle: 'Vai deixar o carro parado?',
    parkedBody:
      'Não sabemos quanto o seu scanner consome com o carro desligado, porque isso depende do aparelho. Se o carro for ficar parado por mais de um dia, retire o scanner.',
    unplug: [
      'Estacione, desligue o motor e tire a chave da ignição.',
      'Toque em "Encerrar conexão agora".',
      'Puxe o scanner reto, segurando pelo corpo dele, sem torcer.',
      'Fora do carro, ninguém por perto consegue se conectar a ele.',
    ],
    protectTitle: 'O que o app faz para proteger o carro',
    protect: [
      'Só envia pedidos de uma lista fechada. Todo o resto é bloqueado antes de sair do celular.',
      'Só apaga códigos depois de confirmar que o motor está desligado e o carro parado.',
      'Para de perguntar quando o carro é desligado ou quando a rede dele dá erro.',
      'Fecha o Bluetooth quando o app fica fora da tela sem nada para ler.',
      'Também fecha, mesmo com a tela aberta, depois de 10 minutos sem sinal de motor ligado e sem você pedir nada.',
    ],
    eventsTitle: 'Últimas interrupções',
    noEvents: 'Nenhuma até agora.',
    unstableTitle: 'O scanner falhou várias vezes nesta semana',
    unstableBody:
      'Na hora da partida isso pode ser normal, porque a tensão cai. Fora dela, pode ser mau contato na tomada ou defeito do aparelho: com o carro parado, retire e encaixe de novo. Se continuar, pare de usar este scanner.',
    shareEvents: 'Compartilhar registro',
    shareTitle: 'Registro de interrupções do RaioX Motor',
    simulated: (when: string) => `${when} · simulação`,
    events: {
      VEHICLE_OFF: 'O carro foi desligado e o app desconectou',
      BUS_FAULT: 'A rede do carro deu erro e o app parou',
      ADAPTER_RESET: 'O scanner reiniciou sozinho',
      ADAPTER_NOT_RESPONDING: 'O scanner parou de responder',
      CONNECTION_LOST: 'A conexão com o scanner caiu',
      IDLE_CLOSED: 'O app desconectou por falta de uso',
      ENGINE_OFF_CLOSED: 'Sem sinal de motor ligado por 10 minutos: o app desconectou',
    },
    strange:
      'Se o carro apresentar qualquer comportamento estranho, pare em local seguro, desligue o motor e retire o scanner. Se continuar, procure uma oficina.',
  },

  probe: {
    title: 'Airbag, ABS e câmbio (Kia/Hyundai)',
    intro:
      'Teste só de leitura, com o motor desligado e a ignição ligada: o app procura esses módulos no endereço usado pela Kia/Hyundai e pede a lista de falhas. Nada é apagado. Depois, compartilhe a gravação abaixo para a gente montar a leitura completa.',
    action: 'Procurar módulos',
    running: 'Procurando…',
    modules: { ABS: 'Freio ABS', SRS: 'Airbag', TCM: 'Câmbio automático' },
    status: {
      DATA: 'Respondeu',
      NEGATIVE: 'Respondeu, mas recusou este pedido',
      NO_DATA: 'Não respondeu',
      ERROR: 'Erro de comunicação',
    },
    restoreFailed: 'O scanner ficou num estado incerto. Conecte de novo antes de continuar.',
    cancelled: 'Cancelado.',
    refused: {
      ENGINE_RUNNING: 'O motor está ligado. Desligue, deixe só a ignição ligada e tente de novo.',
      MOVING: 'O carro está andando. Este teste só roda com o carro parado e o motor desligado.',
      CHARGING:
        'O carro parece ligado: a bateria está sendo carregada. Desligue, espere um minuto, ligue só a ignição e tente de novo.',
      ENGINE_STATE_UNKNOWN:
        'O carro não confirmou que está parado e com o motor desligado. Por segurança, nada foi procurado.',
    },
    kline: {
      title: 'Procurar na linha K',
      intro:
        'Em vários Kia/Hyundai até uns 2012, o airbag e o ABS ficam num fio separado (linha K). Este teste também só lê. Leva uns 20 segundos e depois volta o scanner ao normal.',
      action: 'Procurar airbag e ABS na linha K',
      running: 'Procurando na linha K…',
      status: {
        FOUND: 'Respondeu',
        REFUSED: 'Respondeu, mas recusou a leitura',
        INIT_ERROR: 'Não respondeu',
        NO_REPLY: 'Sem resposta do scanner',
      },
    },
  },

  scannerTest: {
    title: 'Testar o scanner',
    intro:
      'Use no primeiro teste e sempre que algo der errado. O app só lê: não muda nada no carro. No fim, compartilhe a gravação para a gente analisar.',
    safetyTitle: 'Antes de começar',
    safety: [
      'Carro parado, freio de mão puxado e câmbio em P (ou ponto morto).',
      'Basta virar a chave na ignição. Se ligar o motor, só em local aberto e ventilado.',
      'Nada de teste com o carro andando.',
      'Encaixe o scanner na porta do carro, embaixo do painel, antes de conectar.',
    ],
    connect: 'Conectar ao scanner',
    reconnect: 'Conectar de novo',
    backToTest: 'Ver resultado do teste',
    notConnected: 'Ainda não conectado. Conecte para ver o que o scanner e o carro respondem.',
    connectedTo: (name: string) => `Conectado: ${name}`,
    adapterTitle: 'Scanner',
    reportedId: 'Versão informada',
    reportedIdNote: 'Scanners baratos às vezes informam uma versão que não é a real.',
    unknown: 'não informou',
    voltage: 'Bateria (medida pelo scanner)',
    voltageValue: (v: string) => `${v} V`,
    headers: 'Separa respostas de várias centrais',
    yes: 'Sim',
    no: 'Não',
    protocol: 'Protocolo do carro',
    readingsTitle: 'O que o carro informa',
    readingsHint: 'Leituras que o app usa. "Não informa" é normal em alguns carros.',
    supported: 'Informa',
    notSupported: 'Não informa',
    requests: {
      MONITOR_STATUS: 'Luz da injeção e autotestes',
      ENGINE_LOAD: 'Carga do motor',
      COOLANT_TEMP: 'Temperatura do motor',
      ENGINE_RPM: 'Rotação do motor',
      VEHICLE_SPEED: 'Velocidade',
      THROTTLE_POS: 'Acelerador',
      CONTROL_MODULE_VOLTAGE: 'Tensão da central do motor',
      DISTANCE_WITH_MIL: 'Distância com a luz da injeção acesa',
      DISTANCE_SINCE_CLEAR: 'Distância desde que a memória de falhas foi zerada',
      TIME_SINCE_CLEAR: 'Tempo de motor desde que a memória de falhas foi zerada',
      INTAKE_PRESSURE: 'Pressão no coletor de admissão',
      INTAKE_AIR_TEMP: 'Temperatura do ar de admissão',
      MAF_FLOW: 'Fluxo de ar (MAF)',
      TIMING_ADVANCE: 'Avanço da ignição',
      SHORT_FUEL_TRIM_1: 'Correção de combustível de curto prazo',
      LONG_FUEL_TRIM_1: 'Correção de combustível de longo prazo',
      BARO_PRESSURE: 'Pressão atmosférica',
      FUEL_LEVEL: 'Nível de combustível',
    },
    conversationTitle: 'Gravação da conversa',
    conversationBody:
      'Tem só os comandos de leitura que o app enviou e o que o scanner respondeu. Sem placa, chassi, localização ou o endereço do scanner. A última fica guardada no celular até a próxima conexão.',
    conversationEmpty: 'Nada gravado ainda. Conecte ao scanner primeiro.',
    conversationStats: (commands: number, carRequests: number) =>
      `${commands} comandos, ${carRequests} pedidos ao carro`,
    noDataCount: (n: number) => `${n} sem resposta do carro (leitura que ele não tem)`,
    errorCount: (n: number) => `${n} respostas de erro do scanner`,
    unansweredCount: (n: number) => `${n} sem resposta completa`,
    firstReply: (ms: string) => `Primeira resposta do carro: ${ms}`,
    typicalReply: (typical: string, worst: string) =>
      `Resposta típica: ${typical} (pior: ${worst})`,
    ms: (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : `${ms} ms`),
    droppedSteps: (n: number) =>
      `Os ${n} primeiros comandos saíram da gravação (limite de tamanho).`,
    share: 'Compartilhar gravação',
    sharing: 'Preparando...',
    shareFailed: 'Não deu para compartilhar. Tente de novo.',
    shareTextFallback: 'Esta versão do app compartilha a gravação como texto.',
    runCheck: 'Fazer uma verificação completa',
    runCheckHint: 'A verificação também entra na gravação.',
    simulatedNote: 'Dados simulados: esta gravação não é de um carro de verdade.',
    fileTitle: 'Gravação do RaioX Motor',
    reportHeader: 'Gravação do RaioX Motor (teste do scanner)',
    reportOrigin: (origin: string) => `Origem: ${origin}`,
    reportApp: (version: string) => `Versão do app: ${version}`,
    reportJson: 'Gravação completa (para análise):',
    openFromHelp: 'Testar o scanner',
    helpTitle: 'Primeiro teste com o scanner',
    helpBody:
      'Mostra o que o scanner e o carro respondem e grava a conversa para análise. Útil no primeiro uso e quando a conexão falhar.',
  },

  home: {
    greeting: 'Olá!',
    subtitle: 'Vamos cuidar do seu carro hoje?',
    tiles: {
      live: 'Dados ao vivo',
      history: 'Histórico',
      vehicle: 'Meu carro',
      help: 'Ajuda',
      maintenance: 'Manutenção',
      expenses: 'Gastos',
    },
    vehicleEmpty: 'Cadastre o seu carro',
    vehicleEmptyHint: 'Opcional, fica só no celular',
    openVehicle: (name: string) => `Meu carro: ${name}`,
    checkCar: 'Verificar meu carro',
    help: 'Ajuda',
    scannerTitle: 'Scanner',
    scannerConnected: (name: string) => `Conectado: ${name}`,
    scannerDisconnected: 'Não conectado',
    lastCheckTitle: 'Última verificação',
    lastCheckEmpty: 'Você ainda não fez nenhuma verificação.',
    lastCheckAt: (when: string) => `Feita em ${when}`,
    seeResult: 'Ver resultado',
    lastReading: 'Última leitura',
    coolant: 'Temperatura',
    coolantHint: 'Líquido de arrefecimento',
    voltage: 'Tensão da central',
    voltageHint: 'Informada pela central do motor',
    shortcuts: 'Atalhos',
    connected: 'Conectado',
    disconnected: 'Desconectado',
    demo: 'Demonstração',
    shortcutTiles: {
      purchase: 'Comprar usado',
      fuelup: 'Abastecer',
      drives: 'Viagens',
      history: 'Histórico',
    },
    whatYouCanDo: 'O que dá pra fazer',
    openXrayLabel: 'Abrir o Raio-X do carro em 3D',
    faultsChip: { none: 'Nenhum', some: 'Ver quais', unknown: 'Não lido' },
    seeAll: 'Ver tudo',
    seeAllLabel: 'Ver tudo que o app faz',
    askAi: 'Conversar com a RaioX AI',
    faults: 'Falhas',
    faultsUnit: 'códigos',
    engine: 'Motor',
    battery: 'Bateria',
    celsius: '°C',
    volts: 'volts',
    noCar: 'Cadastre o seu carro',
    statusLine: (status: string, when: string | null) => (when ? `${status} · ${when}` : status),
    /** Funções que decidem uma compra ou um conserto: cartões grandes, logo abaixo do carro. */
    highlights: {
      title: 'Entenda e decida',
      purchase: {
        title: 'Vai comprar um usado?',
        body: 'Confira o carro antes de pagar e leve um laudo em PDF.',
        steps: { inspection: 'Vistoria', scanner: 'Scanner', fipe: 'FIPE', report: 'Laudo' },
        stepDone: (step: string) => `${step}: pronto`,
      },
      fipe: { title: 'Tabela FIPE', body: 'A oferta está cara ou barata?' },
      ai: { title: 'RaioX AI', body: 'Pergunte sobre o seu carro.' },
      xray: { title: 'Raio-X em 3D', body: 'Abra o carro e veja onde fica cada peça.' },
    },
    tools: {
      scanner: 'Com o scanner',
      driving: 'Ao volante',
      care: 'Cuidar e gastar menos',
    },
  },

  /** Tela "Recursos" (Ver tudo): tudo que o app faz, por grupo. */
  features: {
    title: 'Recursos',
    search: 'Buscar recurso',
    searchPlaceholder: 'Buscar (ex.: bateria, viagens)',
    noMatch: 'Nenhum recurso com esse nome.',
    /** Outros nomes pelos quais a pessoa procura o diagnóstico expandido. */
    expandedSearch: 'diagnóstico avançado sensores',
    groups: {
      health: 'Saúde do carro',
      live: 'Ao vivo e direção',
      money: 'Gastos e consumo',
      records: 'Compra e histórico',
      more: 'Ajuda e assistente',
      scanner: 'Scanner e testes',
      care: 'Cuidados e alertas',
      travel: 'Viagens e registros',
    },
    items: {
      diagnostic: 'Último resultado',
      clear: 'Apagar luz',
      modules: 'Teste ABS e airbag',
      live: 'Painel ao vivo',
      liveShort: 'Ao vivo',
      performance: '0 a 100',
      drives: 'Viagens',
      fipe: 'Tabela FIPE',
      maintenance: 'Manutenção',
      documents: 'Vencimentos',
      fuelup: 'Abastecer',
      purchase: 'Comprar usado',
      history: 'Histórico',
      battery: 'Bateria',
      ai: 'RaioX AI',
      consumption: 'Consumo',
      expenses: 'Gastos',
      alerts: 'Alertas',
      hud: 'Modo HUD',
      style: 'Estilo de direção',
      recordings: 'Sessões gravadas',
      centralTests: 'Testes da central',
      expanded: 'Diagnóstico expandido',
      monitor: 'Monitorar',
      help: 'Ajuda',
      xray: 'Raio-X',
      repairs: 'Prova do conserto',
    },
  },

  /** Antes e depois da oficina (ADR 0033). Nunca diz que o defeito acabou. */
  repair: {
    title: 'Prova do conserto',
    intro: 'Compara a verificação de antes da oficina com as de depois. Fica só neste celular.',
    start: 'Vou levar para consertar',
    startHint: 'Guarde o antes e compare depois da oficina',
    notFound: 'Este conserto não está mais guardado.',
    emptyTitle: 'Nenhum conserto acompanhado',
    emptyBody:
      'Quando uma verificação achar uma falha, toque em "Vou levar para consertar". Depois da oficina, o app mostra se o código voltou.',
    row: (when: string, status: string, simulated: boolean) =>
      `${when} · ${status}${simulated ? ' · simulado' : ''}`,
    steps: {
      before: 'Verificação de antes guardada',
      service: 'Conserto feito',
      after: 'Verificação depois do conserto',
    },
    status: {
      OPEN: {
        badge: 'Conserto pendente',
        title: 'O antes está guardado',
        body: 'Leve o carro à oficina. Quando ele voltar, toque em "O conserto foi feito" e verifique de novo.',
      },
      WAITING: {
        badge: 'Falta verificar',
        title: 'Agora verifique o carro',
        body: 'Conecte o scanner e faça uma verificação para comparar com a de antes.',
      },
      RETURNED: {
        badge: 'O código está no carro',
        title: 'O código continua ou voltou',
        body: 'Mostre este resultado à oficina. Se o código de antes não foi apagado depois do serviço, ele pode ser o antigo: pergunte se apagaram.',
      },
      TESTING: {
        badge: 'Ainda não dá para dizer',
        title: 'O código não apareceu, mas é cedo',
        body: 'A central ainda não confirmou tudo sozinha. Use o carro normalmente por alguns dias e verifique de novo.',
      },
      PASSED: {
        badge: 'O código não voltou',
        title: 'O código não voltou até agora',
        body: 'A central terminou os autotestes que informa e o código não apareceu. É um bom sinal, não uma garantia.',
      },
    },
    markDone: 'O conserto foi feito',
    checkNow: 'Verificar agora',
    checkAgain: 'Verificar de novo',
    beforeTitle: (when: string) => `Antes, em ${when}`,
    serviceTitle: 'Conserto',
    serviceAt: (when: string) => `Conserto informado em ${when}`,
    serviceLabel: 'O que a oficina fez',
    serviceHint: 'Opcional. Por exemplo: troca da bobina do cilindro 1',
    noService: 'Não informado',
    afterTitle: (when: string) => `Depois, em ${when}`,
    afterNone: 'Depois',
    noCheckAfter: 'Ainda sem verificação depois do conserto.',
    absent: 'não apareceu nesta verificação',
    present: (states: string) => `está no carro (${states})`,
    tests: (done: number, total: number) => `Autotestes da central prontos: ${done} de ${total}`,
    testsUnknown: 'A central não informou os autotestes.',
    newCodes: (codes: string) => `Códigos que não existiam antes: ${codes}`,
    resultTitle: 'Resultado',
    documentTitle: 'Antes e depois do conserto',
    generated: (when: string) => `Gerado em ${when}`,
    pdf: 'Gerar PDF do antes e depois',
    disclaimer:
      'O serviço foi informado pelo dono e não foi conferido. As verificações mostram só o que o carro respondeu ao scanner no dia. Não é laudo, garantia nem prova de qual peça foi trocada.',
    remove: 'Parar de acompanhar',
    removeTitle: 'Parar de acompanhar este conserto?',
    removeBody:
      'O antes e o que você escreveu saem deste celular. As verificações continuam no histórico.',
  },

  /** Foto da falha (modo 02) contada em cenas no carro em 3D (ADR 0033). */
  moment: {
    title: 'Momento da falha',
    open: 'Ver o momento da falha em 3D',
    entry: 'O momento da falha',
    entryHint: 'Velocidade, giro e temperatura quando a luz acendeu, em 3D',
    intro:
      'A central costuma guardar como o carro estava quando a luz acendeu. O app lê essa foto e mostra a cena no carro em 3D.',
    unreadTitle: 'Veja como o carro estava na hora da falha',
    noCheck: 'Verifique o carro para ver o momento da falha',
    tooLate:
      'A foto desta verificação não foi lida. Ela só pode ser lida logo depois de verificar, com o scanner ainda conectado.',
    read: 'Ler a foto da falha',
    otherCode: (code: string) =>
      `A foto guardada na central é do código ${code}, que não está nesta verificação. Verifique o carro de novo.`,
    movingTitle: 'Carro andando',
    movingBody: 'Pare o carro em um lugar seguro para ver a cena.',
    speed: (kmh: string) => `${kmh} km/h`,
    stopped: 'Carro parado',
    speedLabel: 'Velocidade na hora da falha',
    rpm: (rpm: string) => `${rpm} rpm`,
    engineOff: 'Motor sem girar',
    engineLabel: 'Giro do motor na hora da falha',
    load: (pct: string) => `Giro do motor, com ${pct}% de carga`,
    temperature: (state: string) => `Temperatura do motor: ${state}`,
    cold: 'ainda frio',
    warming: 'esquentando',
    warm: 'já quente',
    faultTitle: (code: string) => `Código ${code} gravado`,
    region: (part: string) => `Região para investigar: ${part}`,
    noRegion: 'O desenho não tem a região deste código.',
    goTo: (n: number, total: number, title: string) => `Cena ${n} de ${total}: ${title}`,
    play: 'Continuar',
    pause: 'Pausar',
    again: 'Ver de novo',
    soundOn: 'Ligar som',
    soundOff: 'Tirar som',
    motion: 'Motor no giro da foto, 20× mais lento. Desenho e som ilustrativos.',
    summaryTitle: 'Em uma frase',
    sStopped: 'parado',
    sSpeed: (kmh: string) => `a ${kmh} km/h`,
    sEngineOff: 'com o motor sem girar',
    sRpm: (rpm: string) => `com o motor a ${rpm}`,
    sTemp: (state: string, celsius: string, afterEngine: boolean) =>
      `${afterEngine ? '' : 'com o motor '}${state} (${celsius} °C)`,
    sentence: (what: string) => `Quando a luz acendeu, o carro estava ${what}.`,
    noSentence: 'A central guardou o código, mas não a velocidade, o giro nem a temperatura.',
    caveat:
      'É um instante só. Mostra a situação em que a falha apareceu e não diz a causa nem qual peça trocar.',
    share: 'Enviar para o mecânico',
    shareTitle: (code: string) => `Momento da falha ${code}, pelo RaioX Motor`,
    readAt: (when: string) => `Verificação de ${when}`,
    openXray: 'Girar e explorar no Raio-X',
  },

  /** Carro em 3D ligado às leituras e aos códigos (ADR 0023). */
  xray: {
    title: 'Raio-X',
    entry: 'Raio-X do carro',
    entryHint: 'Seu carro fala. Agora você consegue entender.',
    entryFaultHint: 'Veja no carro onde fica cada falha',
    seeInCar: 'Ver no carro',
    genericCar: 'Carro genérico',
    purchaseCar: 'Carro avaliado na compra',
    connected: 'Conectado',
    disconnected: 'Sem scanner',
    modesLabel: 'Modos do Raio-X',
    modes: { car: 'Meu carro', simulate: 'Simular defeito' },
    liveToggle: 'Ao vivo',
    simulationBanner: 'SIMULAÇÃO — DADOS FICTÍCIOS',
    stageLabel:
      'Carro em 3D. Arraste para girar e toque em uma peça. A lista mostra as mesmas peças.',
    moving: {
      title: 'Carro andando',
      noSpeedTitle: 'Sem a velocidade do carro',
      liveBody: 'Os números seguem ao vivo. Para girar e abrir peças, pare o carro.',
      body: 'Pare o carro para girar e abrir peças.',
    },
    motionLive: 'Na rotação do seu motor, 20× mais lento',
    motionIllustrative: 'Movimento ilustrativo',
    tools: {
      recenter: 'Centralizar',
      shell: 'Lataria',
      shellLevels: { full: 'inteira', faint: 'transparente', off: 'escondida' },
      explode: 'Desmontar',
      engine: 'Ver o motor',
      sound: 'Som',
      list: 'Lista de peças',
      settings: 'Ajustes do desenho',
      /** Nome curto embaixo do ícone. */
      short: {
        recenter: 'Centrar',
        shell: 'Lataria',
        explode: 'Desmontar',
        engine: 'Motor',
        sound: 'Som',
        list: 'Peças',
      },
    },
    allSystems: 'Tudo',
    wideBack: 'Todos os sistemas',
    systemsLabel: 'Escolha um sistema',
    systems: XRAY_SYSTEMS,
    parts: XRAY_PARTS,
    checks: XRAY_CHECKS,
    readings: XRAY_READINGS,
    simulations: XRAY_SIMULATIONS,
    simulationsLabel: 'Escolha uma situação',
    rev: 'Segure para acelerar',
    simulationNote: 'Nada aqui vem do seu carro nem vai para ele.',
    states: {
      serious: 'Aviso crítico',
      problem: 'Problema encontrado',
      attention: 'Investigar',
      warning: 'Ponto de atenção',
      pending: 'Falha pendente',
      clear: 'Nenhuma falha registrada',
      partial: 'Verificação incompleta',
      old: 'Verificação antiga',
      notChecked: 'Ainda não verificado',
      otherModule: 'Fora desta verificação',
      noCode: 'Sem diagnóstico eletrônico',
    },
    stateNotes: {
      serious:
        'A central de alertas confirmou uma leitura fora do limite. Abra o alerta antes de continuar.',
      problem: 'Confirme com a conferência indicada antes de trocar peças.',
      attention: 'O código indica uma região para investigar. Ele não diz qual peça trocar.',
      warning: 'É um sinal para conferir, não a certeza de um defeito.',
      pending:
        'O carro notou algo, mas ainda não confirmou. Vale verificar de novo em alguns dias.',
      clear: 'Não ter código não garante que a peça está boa.',
      partial: 'Parte da verificação não terminou. Ausência de resposta não é ausência de falha.',
      old: 'Faz mais de 30 dias. Verifique de novo para saber como está hoje.',
      notChecked: 'Conecte o scanner e verifique o carro.',
      otherModule: 'Quem vigia esta peça é outro módulo, que a verificação do motor não lê.',
      noCode: 'É uma peça mecânica. Só a inspeção mostra como ela está.',
    },
    diagnosticAt: (when: string) => `Verificação de ${when}`,
    noDiagnosticTitle: 'Ainda não há verificação deste carro',
    noDiagnosticBody:
      'Verifique o carro para ver as regiões com falha ou explore as peças sem scanner.',
    checkCar: 'Verificar meu carro',
    faultsTitle: (n: number) => (n === 1 ? '1 falha encontrada' : `${n} falhas encontradas`),
    noFaults: 'Nenhuma falha registrada nos sistemas consultados',
    pointsTitle: (n: number) => (n === 1 ? '1 ponto para resolver' : `${n} pontos para resolver`),
    seeInXray: 'Ver no Raio-X',
    batteryFact: (when: string, values: string) => `Teste de bateria de ${when}. ${values}`,
    testBattery: 'Testar a bateria',
    /** O que o app achou além dos códigos (ADR 0030). */
    findings: {
      line: (evidence: string, when: string) => `${evidence} · ${when}`,
      batteryEvidence: (row: string, value: string) => `${row}: ${value}`,
      readingEvidence: (name: string, value: string) => `${name}: ${value}, lido na verificação`,
      alertEvidence: 'Medido pelo app durante o uso',
      serviceTitle: (name: string) => `${name}: troca vencida`,
      serviceBody: 'Passou do prazo ou da quilometragem desde o último registro.',
      serviceCustom: 'Pelo intervalo que você definiu',
      serviceGeneric: 'Por um intervalo genérico; confira o manual',
      serviceUrgent:
        'Agende logo. Não é um defeito confirmado, mas atrasar esta troca desgasta outras peças.',
      urgentWarning: 'Ainda não é emergência, mas confira nos próximos dias.',
      actions: {
        battery: 'Abrir o teste de bateria',
        check: 'Abrir a verificação',
        alert: 'Abrir o alerta',
        service: 'Abrir a manutenção',
      },
      electrical: {
        'battery.resting': {
          title: 'Bateria com pouca carga',
          body: 'A tensão está abaixo do esperado para a bateria em repouso.',
          causes: [
            'Bateria no fim da vida útil',
            'Muitos trajetos curtos, que não completam a carga',
            'Algo ligado gastando energia com o carro parado',
            'Alternador que não carrega o suficiente',
          ],
          urgent:
            'O carro pode não dar a próxima partida. Carregue ou teste a bateria antes de uma viagem.',
        },
        'battery.crank': {
          title: 'Bateria fraca na partida',
          body: 'A tensão caiu mais que o esperado durante a partida.',
          causes: [
            'Bateria no fim da vida útil',
            'Bateria com pouca carga no momento do teste',
            'Polos frouxos ou oxidados',
            'Motor de partida pesado, que puxa corrente demais',
          ],
          urgent:
            'O carro pode não dar a próxima partida. Faça um teste de carga numa loja de baterias antes de uma viagem.',
        },
        'charging.low': {
          title: 'Bateria recebendo pouca carga',
          body: 'Com o motor ligado, a tensão ficou abaixo do usual.',
          causes: [
            'Alternador ou regulador de tensão com desgaste',
            'Correia do alternador frouxa ou gasta',
            'Mau contato nos polos ou no aterramento',
          ],
          urgent:
            'Resolva logo. Sem a carga do alternador, o carro usa só a bateria e pode parar quando ela acabar.',
        },
        'charging.high': {
          title: 'Bateria recebendo carga demais',
          body: 'A tensão ficou acima do usual.',
          causes: ['Regulador de tensão do alternador', 'Mau contato no circuito de carga'],
          urgent:
            'Resolva logo. Carga em excesso estraga a bateria e pode danificar módulos eletrônicos.',
        },
      },
      temperature: {
        title: 'Motor quente demais',
        body: 'A temperatura passou do limite que o app usa como referência.',
        causes: [
          'Nível baixo do líquido de arrefecimento ou vazamento',
          'Ventoinha que não liga',
          'Válvula termostática travada',
          'Bomba d’água ou radiador com problema',
        ],
        urgent:
          'Sim. Pare em um lugar seguro, desligue o motor e espere esfriar. Não abra o reservatório quente.',
      },
      mil: {
        title: 'Luz da injeção acesa sem código lido',
        body: 'A central informa a luz acesa, mas nenhum código respondeu. O desenho não tem como dizer a região. Verifique de novo.',
        evidence: 'Lido na central do motor',
      },
    },
    unmapped: (codes: string) => `Não mapeado no desenho: ${codes}.`,
    codeLine: (code: string, title: string | null) => (title ? `${code}: ${title}` : code),
    where: (parts: string) => `Região: ${parts}`,
    openFault: (code: string) => `Entender a ${code}`,
    exploreTitle: 'Toque em uma peça ou escolha um sistema',
    exploreBody: 'Funciona sem scanner e sem internet.',
    genericNote: 'Desenho genérico. As posições podem ser diferentes no seu carro.',
    next: 'Próxima peça',
    previous: 'Peça anterior',
    signs: 'Sinais comuns',
    check: 'O que conferir',
    causes: 'O que costuma causar',
    seeSystem: (name: string) => `Isolar ${name.toLowerCase()}`,
    closePanel: 'Fechar painel',
    expand: 'Mostrar mais',
    collapse: 'Mostrar menos',
    live: {
      title: 'Leituras do seu carro',
      waiting: 'Lendo os primeiros valores…',
      offTitle: 'Conecte o scanner para ver ao vivo',
      offBody: 'O desenho só se move com leituras reais neste modo.',
      connect: 'Conectar o scanner',
      failed: 'A leitura parou. Conecte o scanner de novo.',
      unsupported: 'O carro não informa',
      noAnswer: 'Sem resposta agora',
      stale: 'Leitura antiga',
      notRequested: 'Não lido nesta tela',
      simulated: 'Valor fictício',
      readAt: (when: string) => `Lido em ${when}`,
      illustrative:
        'Pistões, válvulas e fluxos são ilustrativos. Rotação, temperatura, tensão, tanque e borboleta seguem o carro.',
    },
    ask: {
      title: 'Perguntas rápidas',
      questions: {
        cause: 'O que pode ser?',
        urgent: 'É urgente?',
        investigate: 'O que investigar?',
        mechanic: 'O que dizer ao mecânico?',
        cost: 'Quanto custa?',
        data: 'Que dados sustentam isso?',
      },
      ai: 'Analisar com RaioX AI',
      aiQuestion: (part: string, codes: string) =>
        codes
          ? `Explique a relação entre ${codes} e a peça ${part} no meu carro: evidências, causas possíveis, dados que faltam, gravidade e próximos passos.`
          : `Explique a peça ${part} no meu carro: o que os dados disponíveis dizem, o que falta e os próximos passos.`,
      urgentSerious:
        'Há um aviso crítico ativo. Pare em um lugar seguro assim que puder e abra o alerta.',
      urgentCode:
        'O código sozinho não diz a urgência. Leve logo a um mecânico se a luz do painel piscar, o carro perder força, esquentar ou fizer um barulho novo.',
      urgentNone:
        'Não há código desta peça na última verificação. Se você percebeu algum sinal, leve para avaliar mesmo assim.',
      urgentUnknown: 'Sem uma verificação, não dá para dizer. Observe os sinais comuns desta peça.',
      signsLead: (signs: string) => `Sinais comuns quando ela tem problema: ${signs}`,
      mechanicCode: (codes: string, when: string, check: string) =>
        `“O scanner mostrou ${codes} em ${when}. Antes de trocar peças, você pode fazer estes testes e me mostrar o resultado? ${check}”`,
      mechanicFinding: (title: string, evidence: string, when: string, check: string) =>
        `“O app apontou: ${title} (${evidence}, em ${when}). Antes de trocar peças, você pode fazer estes testes e me mostrar o resultado? ${check}”`,
      dataFinding: (title: string, evidence: string, when: string) =>
        `${title}. ${evidence}, em ${when}`,
      mechanicNone: (part: string, check: string) =>
        `“Quero avaliar esta peça: ${part.toLowerCase()}. Você pode fazer estes testes e me mostrar o resultado? ${check}”`,
      cost: 'Ainda não temos uma fonte confiável de preços para a sua região, então não vamos chutar. Peça o orçamento por escrito, com peça e mão de obra separadas.',
      dataNone: 'Nenhum dado lido do carro fala desta peça. O que você vê aqui é explicação geral.',
      dataCode: (code: string, state: string, when: string) =>
        `${code} (${state}), lido em ${when}`,
      dataSource: (source: string) =>
        `Ligação entre código e região: ${source}, definição genérica.`,
    },
    flatHint: 'Desenho simples: toque em um sistema',
    flatUnavailable: 'O 3D não abriu neste aparelho. A lista tem as mesmas informações.',
    back3d: 'Voltar ao 3D',
    settings: {
      title: 'Ajustes do desenho',
      body: 'Formato do carro',
      cylinders: 'Cilindros',
      cylinderOptions: { three: '3 em linha', four: '4 em linha' },
      turbo: 'Tem turbo',
      quality: 'Qualidade',
      effects: 'Animações e brilhos',
      flat: 'Usar desenho simples (2D)',
      bodies: XRAY_BODIES,
      qualities: XRAY_QUALITIES,
      shapeNote:
        'Escolha o que mais parece com o seu carro. V6, V8, híbridos e elétricos ainda não têm desenho próprio.',
      stats: (fps: number, seconds: string) =>
        `Neste aparelho: ${fps} quadros por segundo, abriu em ${seconds} s.`,
      done: 'Pronto',
    },
  },

  connection: {
    bluetoothOff: {
      title: 'O que este aparelho informa',
      body: 'Em algumas multimídias o Bluetooth só serve para música e ligação, e os aplicativos não conseguem usá-lo.',
      turnOn: 'Ligar o Bluetooth',
      turningOn: 'Ligando...',
      failed: 'O aparelho não deixou o aplicativo ligar o Bluetooth.',
      adapter: 'Bluetooth para aplicativos',
      noAdapter: 'Não existe neste aparelho',
      unknown: 'Não informado',
      states: {
        10: 'Desligado',
        11: 'Ligando',
        12: 'Ligado',
        13: 'Desligando',
      } as Readonly<Record<number, string>>,
      paired: 'Aparelhos pareados que o aplicativo enxerga',
      nonePaired: 'Nenhum',
      unnamed: 'Sem nome',
    },
    title: 'Conectar o scanner',
    instructionsIntro: 'Siga estes passos com o carro parado:',
    instructions: [
      'Encontre a porta OBD2. Ela costuma ficar embaixo do painel, perto do volante.',
      'Encaixe o scanner na porta até o fim.',
      'Ligue a chave na posição de ignição. Não precisa ligar o motor.',
    ],
    instructionsDone: 'Já encaixei o scanner',
    permissionTitle: 'Precisamos do Bluetooth',
    permissionBody:
      'O celular vai pedir permissão para usar o Bluetooth. Usamos só para encontrar e conversar com o scanner.',
    permissionAction: 'Permitir Bluetooth',
    scanning: 'Procurando o scanner…',
    devicesTitle: 'Encontramos estes aparelhos',
    devicesHint: 'Toque no seu scanner. Só conectamos no aparelho que você escolher.',
    connectTo: (name: string) => `Conectar a ${name}`,
    lastUsed: (name: string) => `${name} (usado da última vez)`,
    otherDevices: 'Outros aparelhos pareados',
    lastUsedShort: 'Último scanner utilizado',
    likelyScanner: 'Parece um scanner OBD2',
    otherDevice: 'Outro aparelho pareado',
    found: 'Encontrado',
    inProgress: 'Conexão em andamento',
    progressLabel: 'Progresso da conexão',
    progressCount: (done: number, total: number) => `${done} de ${total}`,
    progressTip: 'Se a conexão falhar, mantenha o scanner encaixado e siga as orientações na tela.',
    cancelConnection: 'Cancelar conexão',
    parkedOnly: 'Use somente com o carro parado.',
    progressTitle: 'Conectando',
    steps: {
      found: 'Scanner encontrado',
      bluetooth: 'Bluetooth conectado',
      adapter: 'Scanner respondendo',
      ecu: 'Central do carro respondendo',
      ready: 'Pronto para verificar',
    },
    stepDone: 'concluído',
    stepCurrent: 'em andamento',
    stepPending: 'aguardando',
    readyTitle: 'Tudo pronto para a verificação',
    readyBody: 'O scanner e a central do carro estão respondendo.',
    startCheck: 'Começar a verificação',
    chooseAnother: 'Escolher outro aparelho',
  },

  diagnostic: {
    title: 'Verificando o carro',
    progress: (done: number, total: number) => `${done} de ${total} consultas`,
    keepParked: 'Mantenha o carro parado durante a verificação.',
    notConnectedTitle: 'O scanner não está conectado',
    notConnectedBody: 'Conecte o scanner antes de verificar o carro.',
    goConnect: 'Conectar o scanner',
    seeWhatWasRead: 'Ver o que foi lido',
  },

  requests: {
    PIDS_01_20: 'Descobrindo o que o carro informa',
    PIDS_21_40: 'Descobrindo o que o carro informa',
    PIDS_41_60: 'Descobrindo o que o carro informa',
    MONITOR_STATUS: 'Lendo a luz de injeção',
    ENGINE_LOAD: 'Lendo a carga do motor',
    COOLANT_TEMP: 'Lendo a temperatura do motor',
    ENGINE_RPM: 'Lendo a rotação do motor',
    VEHICLE_SPEED: 'Lendo a velocidade',
    THROTTLE_POS: 'Lendo o acelerador',
    CONTROL_MODULE_VOLTAGE: 'Lendo a tensão elétrica',
    DISTANCE_WITH_MIL: 'Lendo a distância com a luz acesa',
    DISTANCE_SINCE_CLEAR: 'Lendo desde quando a memória de falhas foi zerada',
    TIME_SINCE_CLEAR: 'Lendo desde quando a memória de falhas foi zerada',
    STORED_DTCS: 'Procurando falhas confirmadas',
    PENDING_DTCS: 'Procurando falhas pendentes',
    PERMANENT_DTCS: 'Procurando falhas permanentes',
    INTAKE_PRESSURE: 'Lendo a pressão no coletor de admissão',
    INTAKE_AIR_TEMP: 'Lendo a temperatura do ar de admissão',
    MAF_FLOW: 'Lendo o fluxo de ar',
    TIMING_ADVANCE: 'Lendo o avanço da ignição',
    SHORT_FUEL_TRIM_1: 'Lendo a correção de combustível',
    LONG_FUEL_TRIM_1: 'Lendo a correção de combustível',
    BARO_PRESSURE: 'Lendo a pressão atmosférica',
    FUEL_LEVEL: 'Lendo o nível de combustível',
  } satisfies Record<EcuRequestId, string>,

  /** Gravidade: o que foi encontrado. Nunca diz nada sobre o que deixou de ser lido. */
  severity: {
    NO_CODES_DETECTED: {
      label: 'Sem códigos de falha',
      title: 'Nenhum código de falha encontrado nos sistemas consultados.',
      summary:
        'Isso não garante que o carro esteja sem problemas mecânicos ou eletrônicos. Barulhos, vazamentos e desgaste não aparecem nesta leitura.',
    },
    ATTENTION: {
      label: 'Atenção',
      title: 'Encontramos sinais que merecem atenção.',
      summary: 'O carro registrou pelo menos um código de falha.',
    },
    POTENTIALLY_SERIOUS: {
      label: 'Potencialmente grave',
      title: 'Encontramos sinais potencialmente graves.',
      summary: 'Procure um mecânico de confiança o quanto antes.',
    },
    UNKNOWN: {
      label: 'Não foi possível concluir',
      title: 'Não dá para afirmar se há falhas.',
      summary:
        'Algumas consultas de falhas não responderam. Ausência de resposta não quer dizer ausência de falhas.',
    },
  } satisfies Record<Severity, { label: string; title: string; summary: string }>,

  milOnWithoutCodes:
    'A luz de injeção está acesa, mas o carro não informou nenhum código. Leve a um mecânico de confiança.',
  milOnCodesUnread:
    'A luz de injeção está acesa, e os códigos de falha não chegaram a ser lidos. Leve a um mecânico de confiança.',

  /** Completude: quanto foi lido. Só aparece quando não está completa. */
  completeness: {
    PARTIAL: {
      label: 'Leitura incompleta',
      body: 'Parte das consultas não foi concluída. O que não foi lido pode ter falhas que não aparecem aqui.',
    },
    INCONCLUSIVE: {
      label: 'Leitura inconclusiva',
      body: 'As consultas de códigos de falha não foram concluídas. Veja abaixo o motivo de cada uma.',
    },
  } satisfies Record<Exclude<Completeness, 'COMPLETE'>, { label: string; body: string }>,

  /** Execução: como terminou. Só aparece quando não terminou normalmente. */
  execution: {
    CANCELLED: { label: 'Cancelada', body: 'A verificação foi cancelada antes do fim.' },
    FAILED: {
      label: 'Conexão perdida',
      body: 'A conexão com o scanner caiu durante a verificação.',
    },
  } satisfies Record<Exclude<ExecutionStatus, 'COMPLETED'>, { label: string; body: string }>,

  queryStatus: {
    ANSWERED: 'Respondida',
    UNSUPPORTED: 'Não disponível neste carro',
    NO_DATA: 'Sem resposta do carro',
    TIMEOUT: 'Tempo esgotado',
    INVALID: 'Resposta que não conseguimos entender',
    BUS_ERROR: 'Erro de comunicação no carro',
    REFUSED: 'O carro recusou agora (tente de novo)',
    PARTIAL: 'Só parte das centrais respondeu',
    NOT_RUN: 'Não chegou a ser feita',
  } satisfies Record<QueryStatus, string>,

  faultQueries: {
    MONITOR_STATUS: 'Luz de injeção',
    STORED_DTCS: 'Falhas confirmadas',
    PENDING_DTCS: 'Falhas pendentes',
    PERMANENT_DTCS: 'Falhas permanentes',
  } as Partial<Record<EcuRequestId, string>>,

  nextSteps: {
    NO_CODES_DETECTED: [
      'Continue com as revisões do manual do carro.',
      'Se notar algo diferente ao dirigir, faça uma nova verificação e procure um mecânico.',
    ],
    ATTENTION: [
      'Mostre os códigos de falha desta tela a um mecânico de confiança.',
      'Não troque peças só por causa do código: ele indica onde investigar, não qual peça está ruim.',
      'Se a luz de injeção estiver piscando, ou o carro falhar ou aquecer, evite rodar e procure ajuda.',
    ],
    POTENTIALLY_SERIOUS: [
      'Procure um mecânico de confiança o quanto antes.',
      'Se o carro falhar, aquecer ou fizer barulho anormal, evite rodar e peça ajuda.',
    ],
    UNKNOWN: [
      'Confira se a ignição está ligada e se o scanner está bem encaixado, e tente de novo.',
      'Sem essa leitura, a avaliação de um mecânico é o caminho mais seguro.',
    ],
  } satisfies Record<Severity, string[]>,
  nextStepIncomplete: 'Tente verificar de novo para ler o que ficou de fora.',
  /** Substitui o primeiro passo de "Atenção" quando nenhum código foi lido (só a luz acesa). */
  nextStepMilWithoutCodes:
    'Leve o carro a um mecânico de confiança: a luz acesa indica que a central do motor percebeu algo, mesmo sem código aqui.',

  result: {
    screenTitle: 'Diagnóstico',
    faultsTitle: 'Códigos de falha',
    faultCode: (code: string) => `Código ${code}`,
    seeDetails: 'Ver detalhes',
    showDetails: 'Ver detalhes da leitura',
    tabsLabel: 'Partes do resultado',
    tabs: { SUMMARY: 'O que fazer', TECH: 'Provas', REPORT: 'Relatório' },
    resultLabel: 'Resultado',
    coveredTitle: 'O que foi consultado',
    outsideTitle: 'Fora da cobertura',
    codesCount: (n: number) => (n === 1 ? '1 código' : `${n} códigos`),
    hints: {
      mil: 'Estado informado pela central',
      readiness: 'Testes que a central faz sozinha',
      codes: 'Confirmados, pendentes e permanentes',
      battery: 'Medida pelo scanner',
      outside: 'Não consultado pelo scanner genérico',
      query: 'Consulta não concluída',
    },
    /** Topo do Diagnóstico no estilo de 21/12. */
    overview: {
      points: (n: number) => (n === 1 ? '1 ponto de atenção' : `${n} pontos de atenção`),
      when: (when: string, car: string | null) => (car ? `${when} · ${car}` : when),
      trend: 'Temperatura do motor nas últimas verificações',
      engine: 'Motor',
      cooling: 'Arrefecimento',
      battery: 'Bateria e carga',
      emissions: 'Emissões',
      readinessDetail: (done: number, total: number) => `${done} de ${total} testes prontos`,
      systemsTitle: 'Sistemas do carro',
      short: {
        noCodes: '0 códigos',
        light: 'Luz acesa',
        tests: (done: number, total: number) => `${done}/${total}`,
        testsUnit: 'testes',
      },
      noCodes: 'Sem códigos de falha',
      milOnNoCodes: 'Luz da injeção acesa, sem código lido',
      codeDetail: (title: string, code: string, more: number) =>
        `${title} (${code})${more > 0 ? ` e mais ${more}` : ''}`,
      notRead: 'Não lido nesta verificação',
      chips: {
        attention: 'Atenção',
        high: 'Alta',
        low: 'Baixa',
        normal: 'Normal',
        ok: 'Ok',
        incomplete: 'Incompleto',
        unread: 'Não lido',
      },
      share: 'Compartilhar o resultado',
      aiQuestion: 'Ficou com dúvida? Pergunte à IA',
      aiLink: 'Explicar este resultado →',
      aboutResult: 'Sobre este resultado',
    },
    commonCauses: 'Causas que costumam aparecer',
    seeInCar: 'Ver no carro',
    /**
     * "Posso rodar?": só junta o que já é regra no app (luz vermelha informada, temperatura no
     * limite do alerta, código presente). Não classifica código por código: isso espera a revisão
     * de um mecânico (ADR 0006). Nunca diz que o carro está seguro.
     */
    drive: {
      title: 'Posso rodar?',
      answers: {
        STOP: 'Não rode assim',
        CAUTION: 'Só o necessário, até a oficina',
        UNKNOWN: 'Não dá para dizer',
        CLEAR: 'Nada encontrado no que foi lido',
      },
      stopHot: (temp: string) =>
        `O motor estava a ${temp}. Desligue e espere esfriar antes de conferir a água. Não abra o reservatório quente.`,
      stopLight: (lights: string) =>
        `Você marcou acesa no painel: ${lights}. Resolva isso antes de rodar.`,
      caution:
        'Pare e peça ajuda se a luz da injeção piscar, o carro perder força, esquentar ou fizer um barulho novo.',
      cautionVoltage: 'A tensão está fora do normal: o carro pode não pegar de novo.',
      unknown: 'Parte da leitura não respondeu. Verifique de novo ou leve a um mecânico.',
      clear:
        'O scanner não vê freios, pneus, suspensão nem vazamentos. Se notar algo diferente, pare e confira.',
      again: 'Verifique de novo para saber',
      old: (when: string) => `Esta verificação é de ${when} e não mostra como o carro está agora.`,
      cleared: (when: string) =>
        `Os códigos foram apagados em ${when}, depois desta verificação. Ela não vale mais para agora.`,
    },
    workshop: {
      title: 'O que dizer na oficina',
      share: 'Enviar para o mecânico',
    },
    aiTitle: 'Entenda o resultado com a IA',
    aiSubtitle: 'Em breve: limitações, hipóteses e o que conferir',
    reportTitle: 'Relatório para o mecânico',
    reportHint: 'Só o que foi lido, sem placa, chassi ou localização.',
    hideDetails: 'Esconder detalhes',
    nextStepsTitle: 'Próximos passos',
    readingsTitle: 'Leituras no momento',
    readings: {
      COOLANT_TEMP: 'Temperatura do motor',
      ENGINE_RPM: 'Rotação do motor',
      VEHICLE_SPEED: 'Velocidade',
      ENGINE_LOAD: 'Carga do motor',
      THROTTLE_POS: 'Acelerador',
      CONTROL_MODULE_VOLTAGE: 'Tensão da central do motor',
      DISTANCE_WITH_MIL: 'Distância rodada com a luz da injeção acesa',
      DISTANCE_SINCE_CLEAR: 'Distância desde que a memória de falhas foi zerada',
      TIME_SINCE_CLEAR: 'Motor ligado desde que a memória de falhas foi zerada',
      INTAKE_PRESSURE: 'Pressão no coletor de admissão',
      INTAKE_AIR_TEMP: 'Temperatura do ar de admissão',
      MAF_FLOW: 'Fluxo de ar (MAF)',
      TIMING_ADVANCE: 'Avanço da ignição',
      SHORT_FUEL_TRIM_1: 'Correção de combustível de curto prazo',
      LONG_FUEL_TRIM_1: 'Correção de combustível de longo prazo',
      BARO_PRESSURE: 'Pressão atmosférica',
      FUEL_LEVEL: 'Nível de combustível',
    } as Partial<Record<EcuRequestId, string>>,
    batteryVoltage: 'Tensão da bateria (medida pelo scanner)',
    incompleteTitle: 'O que não foi concluído',
    queriedTitle: 'O que foi consultado',
    queriedSystems: 'Motor e emissões (padrão OBD2)',
    notQueriedTitle: 'O que não foi consultado',
    readAt: (when: string) => `Leitura feita em ${when}`,
    limitationsTitle: 'Limitações desta leitura',
    milTitle: 'Luz de injeção',
    milOn: 'Acesa',
    milOff: 'Apagada',
    milUnknown: 'Não informado',
    checkAgain: 'Verificar de novo',
    emptyTitle: 'Nenhuma verificação ainda',
    emptyBody: 'Faça uma verificação para ver o resultado aqui.',
  },

  summary: {
    title: 'Resumo da última verificação',
    codes: 'Códigos de falha',
    codesNone: 'Nenhum',
    codesUnread: 'Não lidos',
    mil: 'Luz de injeção',
    readiness: 'Autotestes',
    readinessValue: (done: number, total: number) => `${done} de ${total}`,
    battery: 'Bateria',
    unknown: 'Não informado',
    systemsTitle: 'Status dos sistemas',
    engine: 'Motor e emissões',
    engineNone: 'Nenhum código',
    engineCodes: (n: number) => (n === 1 ? '1 código' : `${n} códigos`),
    notQueried: 'Não consultado nesta versão do app',
  },

  readiness: {
    title: 'Autotestes da central',
    intro:
      'A central do motor testa sozinha alguns sistemas enquanto o carro é usado. Esta lista mostra quais testes já terminaram.',
    summary: (done: number, total: number) => `${done} de ${total} concluídos`,
    complete: 'Concluído',
    incomplete: 'Não concluído',
    continuous: 'Roda o tempo todo com o motor ligado',
    incompleteNote:
      'Teste não concluído não é defeito. Os testes recomeçam do zero quando os códigos de falha são apagados ou a bateria é desconectada, e terminam com o uso normal do carro, o que pode levar alguns dias.',
    recentlyCleared:
      'Vários testes ainda não terminaram. Isso pode indicar que os códigos de falha foram apagados ou que a bateria foi desconectada há pouco. Se você está avaliando um carro para comprar, pergunte ao vendedor e verifique de novo depois de alguns dias de uso.',
    unavailable: 'A central não informou os autotestes nesta leitura.',
    recentlyClearedTop:
      'Vários autotestes da central ainda não terminaram. Os códigos de falha podem ter sido apagados há pouco. Veja os detalhes em "Autotestes da central".',
    noneSupported: 'A central não declarou nenhum autoteste.',
    monitors: {
      MISFIRE: 'Falha de combustão',
      FUEL_SYSTEM: 'Sistema de combustível',
      COMPONENTS: 'Componentes do motor',
      CATALYST: 'Catalisador',
      HEATED_CATALYST: 'Catalisador aquecido',
      EVAP_SYSTEM: 'Sistema de vapores do combustível (EVAP)',
      SECONDARY_AIR: 'Injeção de ar secundário',
      AC_REFRIGERANT: 'Gás do ar-condicionado',
      OXYGEN_SENSOR: 'Sonda lambda',
      OXYGEN_SENSOR_HEATER: 'Aquecedor da sonda lambda',
      EGR_SYSTEM: 'Recirculação dos gases (EGR)',
      NMHC_CATALYST: 'Catalisador de hidrocarbonetos',
      NOX_SCR: 'Redução de NOx (SCR / ARLA 32)',
      BOOST_PRESSURE: 'Pressão do turbo',
      EXHAUST_GAS_SENSOR: 'Sensor dos gases do escapamento',
      PM_FILTER: 'Filtro de partículas (DPF)',
      EGR_VVT: 'EGR e comando variável',
    } satisfies Record<ReadinessMonitorId, string>,
  },

  /** Luzes do painel marcadas pela pessoa (o scanner genérico não lê airbag, ABS etc.). */
  dashboard: {
    title: 'Luzes do painel',
    intro:
      'Com o motor ligado, alguma luz continua acesa no painel? Toque nas que você vê. O scanner lê só motor e emissões: airbag, ABS e outras centrais só você consegue informar.',
    noneButton: 'Nenhuma luz acesa',
    noneAnswered: 'Você informou que nenhuma luz estava acesa.',
    change: 'Mudar resposta',
    unanswered: 'Ainda não informado',
    litCount: (n: number) => (n === 1 ? '1 luz acesa' : `${n} luzes acesas`),
    toggleHint: 'Toque para marcar ou desmarcar como acesa',
    alertTitle: 'Luz acesa no painel',
    alertsTitle: (n: number) => (n === 1 ? 'Luz acesa no painel' : `${n} luzes acesas no painel`),
    heroNote: 'Há luz acesa no painel. Veja o aviso abaixo.',
    informedByYou: 'Informado por você, não lido pelo scanner.',
    systemLit: 'Luz acesa (informado por você)',
    nextStepFirst: 'Primeiro, resolva o que as luzes acesas no painel indicam (aviso acima).',
    engineMismatch:
      'A central do motor informou a luz apagada nesta leitura. Se ela continua acesa, pode ser outra luz parecida ou uma falha intermitente: mostre a um mecânico.',
    short: {
      AIRBAG: 'Airbag',
      BRAKE: 'Freio',
      OIL: 'Óleo',
      TEMPERATURE: 'Temperatura',
      BATTERY: 'Bateria',
      ENGINE: 'Injeção',
      ABS: 'Freio ABS',
      STEERING: 'Direção',
      TIRES: 'Pneus',
    } satisfies Record<DashboardLight, string>,
    alerts: {
      AIRBAG: {
        title: 'Luz do airbag acesa',
        body: 'O airbag pode não abrir numa batida. Esta verificação não lê o módulo do airbag, então o motivo não aparece aqui. Leve a uma oficina com scanner de airbag o quanto antes.',
      },
      BRAKE: {
        title: 'Luz do freio acesa',
        body: 'Confira se o freio de mão está totalmente solto e o nível do fluido de freio. Se a luz continuar acesa, não adie: procure um mecânico.',
      },
      OIL: {
        title: 'Luz do óleo acesa',
        body: 'Com o motor ligado, indica pressão de óleo baixa. Desligue o motor assim que puder e confira o nível do óleo. Rodar assim pode danificar o motor.',
      },
      TEMPERATURE: {
        title: 'Luz de temperatura acesa',
        body: 'O motor pode estar superaquecendo. Desligue e espere esfriar antes de conferir o líquido de arrefecimento. Não abra o reservatório com o motor quente.',
      },
      BATTERY: {
        title: 'Luz da bateria acesa',
        body: 'Com o motor ligado, indica que a bateria não está recebendo carga (alternador ou correia). O carro pode parar quando a bateria acabar: procure um mecânico logo.',
      },
      ENGINE: {
        title: 'Luz de injeção acesa',
        body: 'Veja os códigos de falha desta tela. Se a luz estiver piscando, evite acelerar e procure ajuda logo.',
      },
      ABS: {
        title: 'Luz do ABS acesa',
        body: 'O ABS, que evita travar as rodas numa freada forte, pode estar desligado. Esta verificação não lê o módulo do ABS: leve a uma oficina com scanner de ABS. Se a luz do freio também estiver acesa, procure ajuda antes de rodar.',
      },
      STEERING: {
        title: 'Luz da direção acesa',
        body: 'A direção elétrica pode ficar pesada. Esta verificação não lê esse módulo: procure uma oficina.',
      },
      TIRES: {
        title: 'Luz de pressão dos pneus acesa',
        body: 'Confira a calibragem dos quatro pneus. Se a luz continuar acesa com os pneus calibrados, procure uma borracharia ou oficina.',
      },
    } satisfies Record<DashboardLight, { title: string; body: string }>,
  },

  systems: {
    ABS: 'Freios ABS',
    AIRBAG: 'Airbag',
    TRANSMISSION: 'Câmbio',
    BODY: 'Carroceria e conforto',
  } satisfies Record<NotQueriedSystem, string>,

  limitations: {
    GENERIC_OBD_ONLY: 'Lemos só o padrão OBD2 genérico, que cobre motor e emissões.',
    PERMANENT_DTCS_UNSUPPORTED: 'Este carro não informa falhas permanentes.',
    PERMANENT_DTCS_NO_REPLY:
      'Este carro não respondeu à consulta de falhas permanentes, o que é comum em carros mais antigos. As falhas confirmadas e pendentes foram lidas normalmente.',
    SOME_READINGS_UNAVAILABLE: 'Algumas leituras não estão disponíveis neste carro.',
  } satisfies Record<LimitationCode, string>,

  dtcStates: {
    STORED: {
      label: 'Confirmada',
      explanation: 'O carro detectou o problema mais de uma vez e registrou a falha.',
    },
    PENDING: {
      label: 'Pendente',
      explanation:
        'O carro notou algo estranho, mas ainda não confirmou. Pode virar uma falha confirmada.',
    },
    PERMANENT: {
      label: 'Permanente',
      explanation: 'O carro só apaga sozinho depois de confirmar que o problema acabou.',
    },
  } satisfies Record<DtcState, { label: string; explanation: string }>,

  dtcSystems: {
    P: 'motor e câmbio',
    C: 'chassi',
    B: 'carroceria',
    U: 'comunicação entre módulos',
  } satisfies Record<TroubleCode['system'], string>,

  fault: {
    screenTitle: 'Detalhes da falha',
    heading: (system: string) => `Falha registrada em ${system}`,
    readAt: (when: string) => `Verificação de ${when}`,
    trackFirst: (checks: number) =>
      `Primeira vez que este código aparece. ${checks === 2 ? 'A verificação anterior não tinha' : `As ${Number(checks) - 1} verificações anteriores não tinham`}.`,
    trackSeen: (seen: number, checks: number, first: string) =>
      `Apareceu em ${seen} de ${checks} verificações deste carro. A primeira foi em ${first}.`,
    noCatalog:
      'Ainda não temos a explicação deste código no aplicativo. Mostre-o a um mecânico de confiança.',
    whatToDoTitle: 'O que fazer',
    whatToDo: [
      'Mostre este código a um mecânico de confiança.',
      'O código indica onde investigar. Ele não diz qual peça trocar.',
    ],
    technicalTitle: 'Detalhes técnicos',
    technicalShow: 'Mostrar detalhes técnicos',
    technicalHide: 'Esconder detalhes técnicos',
    technicalCode: 'Código',
    technicalModes: 'Encontrado em',
    technicalEcu: 'Módulo',
    unknownEcu: 'Não informado',
    notFound: 'Não encontramos esta falha na última verificação.',
    meaningTitle: 'O que significa?',
    causesTitle: 'Possíveis causas',
    causesNote: 'São causas que costumam aparecer. Só um mecânico, examinando o carro, diz qual é.',
    manufacturerSpecific:
      'Este código é definido pela fabricante do carro, e o significado muda de marca para marca. Mostre-o a um mecânico que tenha o equipamento da marca.',
    catalogNote: 'Explicação geral do RaioX Motor, ainda não revisada por mecânico.',
    explain: explainDtc,
    isManufacturerSpecific,
  },

  privacy,

  help: {
    title: 'Ajuda',
    appearanceTitle: 'Aparência',
    appearances: { dark: 'Escuro', light: 'Claro', system: 'Igual ao celular' },
    items: [
      {
        q: 'Onde fica a porta OBD2?',
        a: 'Na maioria dos carros, embaixo do painel do lado do motorista, perto do volante. Às vezes fica atrás de uma tampinha.',
      },
      {
        q: 'Preciso ligar o motor?',
        a: 'Não. Basta virar a chave na posição de ignição. Se ligar o motor, faça isso com o carro parado em local aberto e ventilado.',
      },
      {
        q: 'O aplicativo mexe no meu carro?',
        a: 'O RaioX Motor lê informações. A única mudança que ele faz é apagar a luz, e só quando você pede e confirma, com o motor desligado.',
      },
      {
        q: 'Meus dados saem do celular?',
        a: 'As leituras e os registros ficam no seu aparelho. Só saem quando você compartilha um relatório ou um arquivo, ou quando pergunta à IA: aí a pergunta e o resumo do carro vão para a OpenAI. Na busca da FIPE pela placa, a placa vai ao Consulta de Placa e nosso servidor não guarda. Veja os detalhes em Ajustes, Privacidade.',
      },
      {
        q: 'Funciona sem internet?',
        a: 'Sim. A verificação funciona sem internet.',
      },
      {
        q: 'Posso apagar a luz de injeção pelo app?',
        a: 'Pode, em Recursos, Apagar luz. Faça isso depois do reparo: apagar não conserta o problema, e a luz volta se a causa continuar. Leia e anote o que apareceu antes.',
      },
      {
        q: 'Por que o app não lê ABS, airbag ou câmbio?',
        a: 'Esta versão lê só o padrão OBD2 do motor e das emissões, que é igual entre as marcas. Os outros módulos usam comandos próprios de cada fabricante.',
      },
    ],
    guideTitle: 'Como fazer uma verificação',
    guide: [
      'Estacione, puxe o freio de mão e deixe o câmbio em P (ou ponto morto).',
      'Encaixe o scanner na porta OBD2, embaixo do painel.',
      'Vire a chave até a ignição (o painel acende). Não precisa ligar o motor.',
      'No app, toque em "Verificar meu carro" e escolha o scanner na lista.',
      'Espere a leitura terminar e veja o resultado. Se quiser, compartilhe com o seu mecânico.',
    ],
    scannerTitle: 'Que scanner usar?',
    scannerBody:
      'Um scanner OBD2 do tipo ELM327 com Bluetooth. Os dois tipos funcionam no Android. Bluetooth LE ("Bluetooth 4.0") aparece direto na lista do app. Bluetooth comum (o que pede senha) precisa ser pareado antes nas configurações de Bluetooth do celular; a senha costuma ser 1234 ou 0000. Scanners Wi-Fi ainda não funcionam.',
    glossaryTitle: 'O que cada leitura quer dizer',
    glossaryNote:
      'Valores típicos de referência. Eles variam de carro para carro; o manual do seu carro vale mais.',
    glossary: [
      {
        term: 'Temperatura do motor',
        meaning:
          'Temperatura do líquido de arrefecimento. Com o motor quente, costuma ficar entre 85 °C e 105 °C.',
      },
      {
        term: 'Rotação do motor',
        meaning:
          'Voltas do motor por minuto (rpm). Em marcha lenta, com o motor quente, costuma ficar entre 650 e 950 rpm.',
      },
      {
        term: 'Carga do motor',
        meaning:
          'Quanto do esforço possível o motor está fazendo, em porcentagem. Parado em marcha lenta, costuma ser baixa.',
      },
      {
        term: 'Acelerador',
        meaning:
          'Quanto a borboleta de ar está aberta. Sem pisar no pedal, fica num valor baixo e estável.',
      },
      {
        term: 'Tensão da bateria',
        meaning:
          'Com o motor desligado, uma bateria boa costuma marcar de 12,4 V a 12,7 V. Com o motor ligado, o alternador leva para algo entre 13,5 V e 14,5 V.',
      },
      {
        term: 'Autotestes da central',
        meaning:
          'Testes que a central do motor faz sozinha com o carro em uso (catalisador, sonda lambda e outros). Quando os códigos de falha são apagados ou a bateria é desligada, eles recomeçam e podem levar alguns dias de uso para terminar.',
      },
      {
        term: 'Código confirmado, pendente ou permanente',
        meaning:
          'Confirmado: a central registrou a falha. Pendente: apareceu uma vez e está em observação. Permanente: só some depois que a central confirmar que o problema acabou.',
      },
    ],
    faqTitle: 'Perguntas frequentes',
    devScenarios: 'Cenários de demonstração (desenvolvimento)',
  },

  devScenarios: {
    title: 'Cenários de demonstração',
    intro:
      'Visível só em builds de desenvolvimento. Escolha o que o scanner simulado vai responder.',
    selected: 'selecionado',
    realScanner: 'Scanner real (Bluetooth)',
    choose: (label: string) => `Usar cenário: ${label}`,
    errorsTitle: 'Prévia das mensagens de erro',
    errorPreviewTitle: 'Prévia de mensagem de erro',
  },

  problems: {
    BLUETOOTH_OFF: {
      title: 'O Bluetooth está desligado',
      body: 'Ligue o Bluetooth do celular para encontrar o scanner.',
      action: 'Abrir configurações',
    },
    PERMISSION_DENIED: {
      title: 'Sem permissão para usar o Bluetooth',
      body: 'Sem essa permissão não conseguimos encontrar o scanner. Você pode liberar nas configurações do celular.',
      action: 'Abrir configurações',
    },
    NO_DEVICE_FOUND: {
      title: 'Não encontramos o scanner',
      body: 'Confira se ele está bem encaixado na porta OBD2 e se a ignição está ligada. Se o seu scanner pede senha, pareie antes nas configurações de Bluetooth do celular (a senha costuma ser 1234 ou 0000).',
      action: 'Procurar de novo',
    },
    ADAPTER_INCOMPATIBLE: {
      title: 'Este aparelho não parece ser um scanner compatível',
      body: 'Escolha outro aparelho da lista ou confira o modelo do seu scanner.',
      action: 'Escolher outro aparelho',
    },
    ADAPTER_NOT_RESPONDING: {
      title: 'O scanner não respondeu',
      body: 'Tire o scanner da porta, espere alguns segundos e encaixe de novo.',
      action: 'Tentar de novo',
    },
    VEHICLE_NOT_RESPONDING: {
      title: 'O carro não respondeu',
      body: 'Confira se a ignição está ligada. Alguns carros só respondem com a chave na posição de ignição.',
      action: 'Tentar de novo',
    },
    CONNECTION_LOST: {
      title: 'A conexão caiu',
      body: 'O celular perdeu contato com o scanner. Deixe o celular perto do carro e tente de novo.',
      action: 'Conectar de novo',
    },
    VEHICLE_OFF: {
      title: 'O carro parece desligado',
      body: 'Ele parou de responder, então o app desconectou para não gastar a bateria. Ligue a ignição e conecte de novo.',
      action: 'Conectar de novo',
    },
    BUS_FAULT: {
      title: 'A rede do carro deu erro',
      body: 'O app parou de perguntar e desconectou, por segurança. Tire o scanner da porta. Se o painel mostrar algo estranho, não insista e procure um mecânico.',
      action: 'Tentar de novo',
    },
    ADAPTER_RESET: {
      title: 'O scanner reiniciou sozinho',
      body: 'Isso acontece quando a energia dele oscila, como na partida do motor. O app desconectou para não ler valores errados.',
      action: 'Conectar de novo',
    },
    TIMEOUT: {
      title: 'Demorou demais para responder',
      body: 'O scanner ou o carro não responderam a tempo. Tente de novo.',
      action: 'Tentar de novo',
    },
    CANCELLED: {
      title: 'Verificação cancelada',
      body: 'Nada foi alterado no carro. Você pode verificar de novo quando quiser.',
      action: 'Voltar ao início',
    },
    COMMUNICATION_FAILURE: {
      title: 'Falha na comunicação',
      body: 'O scanner mandou uma resposta que não conseguimos entender. Tente de novo.',
      action: 'Tentar de novo',
    },
    PARTIAL_READING: {
      title: 'Leitura parcial',
      body: 'Conseguimos ler só uma parte das informações. O resultado mostra o que ficou de fora.',
      action: 'Ver resultado',
    },
    NO_INTERNET: {
      title: 'Você está sem internet',
      body: 'Sem problema: a verificação do carro funciona sem internet.',
      action: 'Continuar',
    },
    TRANSPORT_UNAVAILABLE: {
      title: 'Conexão com scanner ainda não disponível',
      body: 'Esta versão do aplicativo ainda não conecta a um scanner de verdade. Nenhum carro foi lido.',
      action: 'Voltar ao início',
    },
    DATA_UNAVAILABLE: {
      title: 'Informação indisponível',
      body: 'Este carro não informa este dado pelo padrão OBD2.',
      action: 'Entendi',
    },
  } satisfies Record<ProblemSituation, MessageWithAction>,
} as const;
