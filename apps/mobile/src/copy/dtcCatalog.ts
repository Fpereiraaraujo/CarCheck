/**
 * Explicações em português dos códigos genéricos de motor (P0xxx) mais comuns, escritas pelo
 * CarCheck a partir das definições padronizadas (SAE J2012 / ISO 15031-6). Os títulos seguem o
 * significado oficial; os textos e as causas são orientação geral, não diagnóstico.
 *
 * Ainda NÃO revisado por mecânico (pendência do M4). Nada aqui muda a gravidade do resultado:
 * POTENTIALLY_SERIOUS continua reservado até a revisão (ADR 0006).
 */
export interface DtcExplanation {
  /** O que o código significa, em linguagem simples. */
  title: string;
  /** O que a central do motor percebeu. */
  explanation: string;
  /** Causas que costumam aparecer. Não é lista de peças para trocar. */
  causes: readonly string[];
}

const misfire = (where: string): DtcExplanation => ({
  title: `Falha de combustão ${where}`,
  explanation:
    'A central percebeu que a queima da mistura não aconteceu direito, pela variação na rotação do motor. O carro pode tremer, perder força ou gastar mais.',
  causes: [
    'Vela de ignição gasta ou bobina com defeito',
    'Bico injetor sujo ou travado',
    'Entrada de ar falso (mangueira solta ou rachada)',
    'Combustível de baixa qualidade',
    'Problema mecânico, como compressão baixa',
  ],
});

const o2Sensor = (sensor: 1 | 2, problem: string, explanation: string): DtcExplanation => ({
  title: `Sonda lambda ${sensor === 1 ? 'antes' : 'depois'} do catalisador: ${problem}`,
  explanation,
  causes: [
    'Sonda lambda desgastada ou contaminada',
    'Fio ou conector da sonda danificado',
    ...(sensor === 1
      ? ['Mistura muito pobre ou muito rica por outro motivo']
      : ['Catalisador com problema']),
    'Vazamento no escapamento perto da sonda',
  ],
});

export const DTC_CATALOG: Readonly<Record<string, DtcExplanation>> = {
  P0010: {
    title: 'Comando de válvulas variável (admissão, banco 1): problema no circuito',
    explanation:
      'A central não conseguiu controlar direito a válvula que ajusta o tempo de abertura das válvulas do motor.',
    causes: [
      'Válvula solenoide do comando com defeito',
      'Fio ou conector danificado',
      'Óleo sujo ou abaixo do nível',
    ],
  },
  P0011: {
    title: 'Comando de válvulas (admissão, banco 1): ponto adiantado demais',
    explanation:
      'O ajuste do comando de válvulas ficou fora do que a central pediu. Isso costuma ter relação com o óleo do motor.',
    causes: [
      'Óleo velho, errado ou abaixo do nível',
      'Válvula solenoide do comando travada',
      'Corrente de comando esticada',
    ],
  },
  P0016: {
    title: 'Sinais do virabrequim e do comando não batem (banco 1)',
    explanation:
      'A posição do virabrequim e a do comando de válvulas não estão sincronizadas como deveriam.',
    causes: [
      'Corrente ou correia dentada fora do ponto ou esticada',
      'Sensor de rotação ou de fase com defeito',
      'Problema no comando variável',
    ],
  },
  P0100: {
    title: 'Sensor de fluxo de ar (MAF): problema no circuito',
    explanation:
      'A central não está recebendo um sinal válido do sensor que mede o ar que entra no motor.',
    causes: ['Sensor MAF com defeito', 'Fio ou conector danificado'],
  },
  P0101: {
    title: 'Sensor de fluxo de ar (MAF): leitura fora do esperado',
    explanation: 'O sensor manda um sinal, mas o valor não combina com o funcionamento do motor.',
    causes: ['Sensor MAF sujo', 'Filtro de ar muito sujo', 'Entrada de ar falso depois do sensor'],
  },
  P0102: {
    title: 'Sensor de fluxo de ar (MAF): sinal baixo',
    explanation: 'O sinal do sensor que mede o ar está abaixo do normal.',
    causes: ['Sensor MAF com defeito ou sujo', 'Fio interrompido ou mau contato'],
  },
  P0103: {
    title: 'Sensor de fluxo de ar (MAF): sinal alto',
    explanation: 'O sinal do sensor que mede o ar está acima do normal.',
    causes: ['Sensor MAF com defeito', 'Fio em curto'],
  },
  P0105: {
    title: 'Sensor de pressão do coletor (MAP): problema no circuito',
    explanation:
      'A central não recebe um sinal válido do sensor de pressão no coletor de admissão.',
    causes: [
      'Sensor MAP com defeito',
      'Mangueira de vácuo do sensor solta',
      'Fio ou conector danificado',
    ],
  },
  P0106: {
    title: 'Sensor de pressão do coletor (MAP): leitura fora do esperado',
    explanation: 'O valor de pressão no coletor não combina com o funcionamento do motor.',
    causes: ['Entrada de ar falso', 'Mangueira de vácuo rachada', 'Sensor MAP com defeito'],
  },
  P0110: {
    title: 'Sensor de temperatura do ar de admissão: problema no circuito',
    explanation:
      'A central não recebe um sinal válido do sensor que mede a temperatura do ar que entra.',
    causes: ['Sensor com defeito', 'Fio ou conector danificado'],
  },
  P0112: {
    title: 'Sensor de temperatura do ar de admissão: sinal baixo',
    explanation: 'O sensor indica uma temperatura do ar alta demais para ser verdade.',
    causes: ['Fio em curto', 'Sensor com defeito'],
  },
  P0113: {
    title: 'Sensor de temperatura do ar de admissão: sinal alto',
    explanation: 'O sensor indica uma temperatura do ar baixa demais para ser verdade.',
    causes: ['Conector solto ou fio interrompido', 'Sensor com defeito'],
  },
  P0115: {
    title: 'Sensor de temperatura do motor: problema no circuito',
    explanation: 'A central não recebe um sinal válido do sensor de temperatura da água do motor.',
    causes: ['Sensor de temperatura com defeito', 'Fio ou conector danificado'],
  },
  P0116: {
    title: 'Sensor de temperatura do motor: leitura fora do esperado',
    explanation: 'A temperatura informada não combina com o tempo de funcionamento do motor.',
    causes: [
      'Sensor com defeito',
      'Válvula termostática presa',
      'Nível de líquido de arrefecimento baixo',
    ],
  },
  P0117: {
    title: 'Sensor de temperatura do motor: sinal baixo',
    explanation: 'O sensor indica o motor quente demais para ser verdade.',
    causes: ['Fio em curto', 'Sensor com defeito'],
  },
  P0118: {
    title: 'Sensor de temperatura do motor: sinal alto',
    explanation: 'O sensor indica o motor frio demais para ser verdade.',
    causes: ['Conector solto ou fio interrompido', 'Sensor com defeito'],
  },
  P0120: {
    title: 'Sensor de posição da borboleta (TPS): problema no circuito',
    explanation:
      'A central não recebe um sinal válido do sensor que mede quanto o acelerador abriu a borboleta.',
    causes: [
      'Sensor TPS com defeito',
      'Corpo de borboleta com defeito',
      'Fio ou conector danificado',
    ],
  },
  P0121: {
    title: 'Sensor de posição da borboleta (TPS): leitura fora do esperado',
    explanation: 'A posição da borboleta não combina com outros sinais do motor.',
    causes: ['Sensor TPS gasto', 'Corpo de borboleta sujo'],
  },
  P0122: {
    title: 'Sensor de posição da borboleta (TPS): sinal baixo',
    explanation: 'O sinal do sensor da borboleta está abaixo do normal.',
    causes: ['Fio interrompido ou em curto', 'Sensor TPS com defeito'],
  },
  P0123: {
    title: 'Sensor de posição da borboleta (TPS): sinal alto',
    explanation: 'O sinal do sensor da borboleta está acima do normal.',
    causes: ['Fio em curto', 'Sensor TPS com defeito'],
  },
  P0125: {
    title: 'Motor demora para atingir a temperatura de trabalho',
    explanation:
      'O motor não esquentou o suficiente, no tempo esperado, para a central passar a usar a sonda lambda.',
    causes: [
      'Válvula termostática aberta ou presa',
      'Sensor de temperatura com defeito',
      'Nível de líquido de arrefecimento baixo',
    ],
  },
  P0128: {
    title: 'Temperatura do motor abaixo da esperada (termostato)',
    explanation: 'O motor fica abaixo da temperatura de trabalho por tempo demais.',
    causes: [
      'Válvula termostática presa aberta',
      'Sensor de temperatura com defeito',
      'Ventoinha ligada o tempo todo',
    ],
  },
  P0130: o2Sensor(
    1,
    'problema no circuito',
    'A central não recebe um sinal válido da sonda lambda que fica antes do catalisador.',
  ),
  P0131: o2Sensor(
    1,
    'tensão baixa',
    'A sonda antes do catalisador indica mistura pobre o tempo todo ou sinal baixo demais.',
  ),
  P0132: o2Sensor(
    1,
    'tensão alta',
    'A sonda antes do catalisador indica mistura rica o tempo todo ou sinal alto demais.',
  ),
  P0133: o2Sensor(
    1,
    'resposta lenta',
    'A sonda antes do catalisador está demorando para reagir às mudanças da mistura.',
  ),
  P0134: o2Sensor(
    1,
    'sem atividade',
    'A sonda antes do catalisador não está variando o sinal como deveria.',
  ),
  P0135: {
    title: 'Aquecedor da sonda lambda antes do catalisador: problema no circuito',
    explanation: 'A resistência que aquece a sonda lambda não está funcionando direito.',
    causes: [
      'Sonda lambda com aquecedor queimado',
      'Fusível do aquecedor queimado',
      'Fio ou conector danificado',
    ],
  },
  P0136: o2Sensor(
    2,
    'problema no circuito',
    'A central não recebe um sinal válido da sonda lambda que fica depois do catalisador.',
  ),
  P0137: o2Sensor(2, 'tensão baixa', 'A sonda depois do catalisador manda um sinal baixo demais.'),
  P0138: o2Sensor(2, 'tensão alta', 'A sonda depois do catalisador manda um sinal alto demais.'),
  P0141: {
    title: 'Aquecedor da sonda lambda depois do catalisador: problema no circuito',
    explanation: 'A resistência que aquece a segunda sonda lambda não está funcionando direito.',
    causes: [
      'Sonda lambda com aquecedor queimado',
      'Fusível do aquecedor queimado',
      'Fio ou conector danificado',
    ],
  },
  P0171: {
    title: 'Mistura pobre (banco 1)',
    explanation:
      'A central está colocando mais combustível do que o normal para compensar falta de combustível ou excesso de ar, e chegou ao limite.',
    causes: [
      'Entrada de ar falso (mangueira solta ou rachada)',
      'Bomba ou filtro de combustível fraco',
      'Bico injetor sujo',
      'Sensor de fluxo de ar sujo',
    ],
  },
  P0172: {
    title: 'Mistura rica (banco 1)',
    explanation:
      'A central está tirando combustível além do normal para compensar excesso de combustível, e chegou ao limite.',
    causes: [
      'Bico injetor vazando',
      'Pressão de combustível alta',
      'Filtro de ar muito sujo',
      'Sensor de fluxo de ar ou sonda lambda com leitura errada',
    ],
  },
  P0300: misfire('em vários cilindros (aleatória)'),
  P0301: misfire('no cilindro 1'),
  P0302: misfire('no cilindro 2'),
  P0303: misfire('no cilindro 3'),
  P0304: misfire('no cilindro 4'),
  P0325: {
    title: 'Sensor de detonação: problema no circuito',
    explanation: 'A central não recebe um sinal válido do sensor que detecta "batida de pino".',
    causes: ['Sensor de detonação com defeito ou solto', 'Fio ou conector danificado'],
  },
  P0335: {
    title: 'Sensor de rotação do virabrequim: problema no circuito',
    explanation:
      'A central não recebe um sinal válido do sensor que mede a rotação do motor. O motor pode morrer ou não pegar.',
    causes: [
      'Sensor de rotação com defeito',
      'Fio ou conector danificado',
      'Roda fônica danificada',
    ],
  },
  P0340: {
    title: 'Sensor de posição do comando (fase): problema no circuito',
    explanation:
      'A central não recebe um sinal válido do sensor de posição do comando de válvulas.',
    causes: [
      'Sensor de fase com defeito',
      'Fio ou conector danificado',
      'Correia ou corrente fora do ponto',
    ],
  },
  P0401: {
    title: 'Recirculação de gases (EGR): fluxo insuficiente',
    explanation: 'Está passando menos gás de escape pela válvula EGR do que a central esperava.',
    causes: ['Válvula EGR suja ou travada', 'Passagens da EGR entupidas com carvão'],
  },
  P0420: {
    title: 'Catalisador com eficiência abaixo do limite (banco 1)',
    explanation:
      'Comparando as duas sondas lambda, a central concluiu que o catalisador não está limpando os gases como deveria.',
    causes: [
      'Catalisador desgastado',
      'Sonda lambda depois do catalisador com defeito',
      'Vazamento no escapamento',
      'Falhas de combustão antigas que danificaram o catalisador',
    ],
  },
  P0440: {
    title: 'Sistema de vapores do tanque (EVAP): problema',
    explanation:
      'O sistema que segura os vapores de combustível do tanque não passou no teste da central.',
    causes: [
      'Tampa do tanque mal fechada ou com vedação gasta',
      'Mangueira do sistema rachada',
      'Válvula de purga com defeito',
    ],
  },
  P0441: {
    title: 'Sistema de vapores do tanque (EVAP): fluxo de purga incorreto',
    explanation: 'O fluxo de vapores do cânister para o motor não está como a central esperava.',
    causes: ['Válvula de purga travada', 'Mangueira entupida ou solta'],
  },
  P0442: {
    title: 'Sistema de vapores do tanque (EVAP): vazamento pequeno',
    explanation:
      'A central detectou um pequeno vazamento no sistema que segura os vapores de combustível.',
    causes: ['Tampa do tanque mal fechada ou com vedação gasta', 'Mangueira com rachadura pequena'],
  },
  P0443: {
    title: 'Válvula de purga do cânister: problema no circuito',
    explanation:
      'A central não consegue comandar direito a válvula que manda os vapores do tanque para o motor.',
    causes: ['Válvula de purga com defeito', 'Fio ou conector danificado'],
  },
  P0455: {
    title: 'Sistema de vapores do tanque (EVAP): vazamento grande',
    explanation:
      'A central detectou um vazamento grande no sistema que segura os vapores de combustível.',
    causes: ['Tampa do tanque aberta ou faltando', 'Mangueira solta', 'Cânister danificado'],
  },
  P0456: {
    title: 'Sistema de vapores do tanque (EVAP): vazamento muito pequeno',
    explanation: 'A central detectou um vazamento muito pequeno no sistema de vapores do tanque.',
    causes: ['Vedação da tampa do tanque gasta', 'Mangueira com microfissura'],
  },
  P0500: {
    title: 'Sensor de velocidade do veículo: problema',
    explanation: 'A central não está recebendo um sinal de velocidade válido.',
    causes: ['Sensor de velocidade com defeito', 'Fio ou conector danificado'],
  },
  P0505: {
    title: 'Controle da marcha lenta: problema',
    explanation: 'A central não está conseguindo manter a rotação da marcha lenta no valor certo.',
    causes: [
      'Corpo de borboleta sujo',
      'Válvula de marcha lenta com defeito',
      'Entrada de ar falso',
    ],
  },
  P0506: {
    title: 'Marcha lenta abaixo do esperado',
    explanation: 'A rotação em marcha lenta está mais baixa do que a central pediu.',
    causes: ['Corpo de borboleta sujo', 'Válvula de marcha lenta com defeito'],
  },
  P0507: {
    title: 'Marcha lenta acima do esperado',
    explanation: 'A rotação em marcha lenta está mais alta do que a central pediu.',
    causes: [
      'Entrada de ar falso',
      'Corpo de borboleta com defeito',
      'Válvula de marcha lenta travada aberta',
    ],
  },
  P0560: {
    title: 'Tensão do sistema elétrico: problema',
    explanation: 'A tensão que chega à central está fora do esperado.',
    causes: ['Bateria fraca', 'Alternador com problema', 'Mau contato nos cabos da bateria'],
  },
  P0562: {
    title: 'Tensão do sistema elétrico baixa',
    explanation: 'A tensão que chega à central está abaixo do normal.',
    causes: [
      'Bateria fraca ou descarregada',
      'Alternador não carregando',
      'Terminais da bateria oxidados',
    ],
  },
  P0563: {
    title: 'Tensão do sistema elétrico alta',
    explanation: 'A tensão que chega à central está acima do normal.',
    causes: ['Regulador de tensão do alternador com defeito'],
  },
  P0700: {
    title: 'Câmbio automático: há falha registrada no módulo do câmbio',
    explanation:
      'A central do motor avisa que o módulo do câmbio guardou uma falha. O código detalhado fica no módulo do câmbio, que esta versão do app não consulta.',
    causes: ['Diversas: só a leitura do módulo do câmbio diz qual é'],
  },
  P0715: {
    title: 'Câmbio: sensor de rotação de entrada (turbina) com problema',
    explanation: 'O módulo do câmbio não recebe um sinal válido da rotação de entrada do câmbio.',
    causes: ['Sensor com defeito', 'Fio ou conector danificado', 'Problema interno do câmbio'],
  },
  P0720: {
    title: 'Câmbio: sensor de rotação de saída com problema',
    explanation: 'O módulo do câmbio não recebe um sinal válido da rotação de saída do câmbio.',
    causes: ['Sensor com defeito', 'Fio ou conector danificado'],
  },
  P0740: {
    title: 'Câmbio: embreagem do conversor de torque, problema no circuito',
    explanation:
      'O módulo do câmbio não consegue comandar direito o travamento do conversor de torque.',
    causes: [
      'Solenoide do conversor com defeito',
      'Fio ou conector danificado',
      'Óleo do câmbio velho ou baixo',
    ],
  },
  P0741: {
    title: 'Câmbio: embreagem do conversor de torque não trava como deveria',
    explanation:
      'O travamento do conversor de torque não está funcionando como o módulo do câmbio espera.',
    causes: [
      'Óleo do câmbio velho ou baixo',
      'Solenoide do conversor com defeito',
      'Desgaste interno do conversor',
    ],
  },
};

/**
 * Códigos definidos por cada montadora (SAE J2012): P1xxx, P30xx–P33xx e, em chassi,
 * carroceria e rede, os que começam com 1 ou 2 (ex.: B1xxx, U2xxx). O app não dá significado
 * a eles para não inventar uma explicação errada.
 */
export function isManufacturerSpecific(code: string): boolean {
  const c = code.toUpperCase();
  if (c.startsWith('P')) return c[1] === '1' || (c[1] === '3' && /[0-3]/.test(c[2] ?? ''));
  return /^[CBU][12]/.test(c);
}

export function explainDtc(code: string): DtcExplanation | null {
  return DTC_CATALOG[code] ?? null;
}
