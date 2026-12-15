/**
 * Explicações em português dos códigos genéricos de motor (P0xxx e P2xxx) mais comuns, escritas pelo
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

const injector = (cylinder: number): DtcExplanation => ({
  title: `Bico injetor do cilindro ${cylinder}: circuito aberto ou com problema`,
  explanation:
    'A central percebeu um problema elétrico no bico injetor desse cilindro. O motor pode falhar ou tremer.',
  causes: ['Bico injetor com defeito', 'Fio rompido ou conector solto', 'Problema no chicote'],
});

const coil = (letter: string): DtcExplanation => ({
  title: `Bobina de ignição ${letter}: problema no circuito`,
  explanation:
    'A central percebeu um problema no circuito de uma das bobinas que geram a faísca das velas. Costuma vir junto com falha de combustão.',
  causes: [
    'Bobina de ignição com defeito',
    'Fio ou conector danificado',
    'Vela ou cabo de vela com problema',
  ],
});

const gearRatio = (where: string): DtcExplanation => ({
  title: `Câmbio: relação de marcha incorreta ${where}`,
  explanation:
    'O módulo do câmbio comparou a rotação de entrada e a de saída e a conta não fechou: o câmbio pode estar patinando.',
  causes: [
    'Óleo do câmbio velho, baixo ou errado',
    'Solenoide de troca de marcha com problema',
    'Desgaste interno do câmbio',
  ],
});

const shiftSolenoid = (letter: string): DtcExplanation => ({
  title: `Câmbio: solenoide de troca de marcha ${letter} com problema`,
  explanation:
    'O módulo do câmbio não consegue comandar direito uma das válvulas que fazem as trocas de marcha. As trocas podem ficar duras ou o câmbio pode travar em uma marcha.',
  causes: ['Solenoide com defeito', 'Fio ou conector danificado', 'Óleo do câmbio sujo'],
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
  P0012: {
    title: 'Comando de válvulas (admissão, banco 1): ponto atrasado demais',
    explanation:
      'O ajuste do comando de válvulas de admissão ficou mais atrasado do que a central pediu. Costuma ter relação com o óleo do motor.',
    causes: [
      'Óleo velho, errado ou abaixo do nível',
      'Válvula solenoide do comando travada',
      'Corrente de distribuição esticada',
    ],
  },
  P0013: {
    title: 'Comando de válvulas (escape, banco 1): problema no circuito do atuador',
    explanation:
      'A central não conseguiu comandar direito a válvula que ajusta o comando de válvulas de escape.',
    causes: ['Válvula solenoide com defeito', 'Fio ou conector danificado'],
  },
  P0014: {
    title: 'Comando de válvulas (escape, banco 1): ponto adiantado demais',
    explanation:
      'O ajuste do comando de válvulas de escape ficou fora do que a central pediu. Costuma ter relação com o óleo do motor.',
    causes: [
      'Óleo velho, errado ou abaixo do nível',
      'Válvula solenoide do comando travada',
      'Corrente de distribuição esticada',
    ],
  },
  P0030: {
    title: 'Aquecedor da sonda lambda antes do catalisador: problema no circuito',
    explanation:
      'A sonda lambda tem uma resistência que a aquece para funcionar logo depois da partida. A central percebeu um problema no circuito dessa resistência.',
    causes: ['Sonda lambda com a resistência queimada', 'Fusível, fio ou conector com problema'],
  },
  P0036: {
    title: 'Aquecedor da sonda lambda depois do catalisador: problema no circuito',
    explanation:
      'A central percebeu um problema no circuito que aquece a sonda lambda que fica depois do catalisador.',
    causes: ['Sonda lambda com a resistência queimada', 'Fusível, fio ou conector com problema'],
  },
  P0107: {
    title: 'Sensor de pressão do coletor (MAP): sinal baixo',
    explanation:
      'O sinal do sensor que mede a pressão no coletor de admissão está abaixo do possível.',
    causes: ['Sensor com defeito', 'Fio rompido ou conector solto', 'Mangueira do sensor solta'],
  },
  P0108: {
    title: 'Sensor de pressão do coletor (MAP): sinal alto',
    explanation:
      'O sinal do sensor que mede a pressão no coletor de admissão está acima do possível.',
    causes: ['Sensor com defeito', 'Fio em curto ou conector com problema'],
  },
  P0111: {
    title: 'Sensor de temperatura do ar admitido: leitura fora do esperado',
    explanation:
      'A temperatura do ar informada pelo sensor não combina com as outras leituras do motor.',
    causes: ['Sensor com defeito ou sujo', 'Mau contato no conector'],
  },
  P0126: {
    title: 'Motor demorando para atingir a temperatura de trabalho',
    explanation:
      'O motor não esquentou o suficiente no tempo esperado para a central trabalhar normalmente.',
    causes: [
      'Válvula termostática travada aberta',
      'Sensor de temperatura do motor com defeito',
      'Nível do líquido de arrefecimento baixo',
    ],
  },
  P0201: injector(1),
  P0202: injector(2),
  P0203: injector(3),
  P0204: injector(4),
  P0230: {
    title: 'Bomba de combustível: problema no circuito principal',
    explanation:
      'A central percebeu um problema no circuito que liga a bomba de combustível. O carro pode falhar ou não pegar.',
    causes: ['Relé ou fusível da bomba', 'Fio ou conector danificado', 'Bomba com defeito'],
  },
  P0305: misfire('no cilindro 5'),
  P0306: misfire('no cilindro 6'),
  P0327: {
    title: 'Sensor de detonação: sinal baixo',
    explanation:
      'O sensor que escuta batidas de pino no motor está mandando um sinal mais baixo que o possível.',
    causes: ['Sensor com defeito ou solto', 'Fio ou conector danificado'],
  },
  P0328: {
    title: 'Sensor de detonação: sinal alto',
    explanation:
      'O sensor que escuta batidas de pino no motor está mandando um sinal mais alto que o possível.',
    causes: ['Sensor com defeito', 'Fio em curto ou com interferência', 'Ruído mecânico no motor'],
  },
  P0336: {
    title: 'Sensor de rotação (virabrequim): sinal fora do esperado',
    explanation:
      'O sinal do sensor que informa a rotação e a posição do motor está irregular. O carro pode morrer ou ter dificuldade para pegar.',
    causes: [
      'Sensor com defeito ou sujo',
      'Roda fônica danificada',
      'Fio ou conector com mau contato',
    ],
  },
  P0341: {
    title: 'Sensor de fase (comando de válvulas): sinal fora do esperado',
    explanation:
      'O sinal do sensor que informa a posição do comando de válvulas não combina com o da rotação do motor.',
    causes: [
      'Sensor com defeito',
      'Fio ou conector com mau contato',
      'Correia ou corrente de distribuição fora do ponto',
    ],
  },
  P0351: coil('A'),
  P0352: coil('B'),
  P0353: coil('C'),
  P0354: coil('D'),
  P0421: {
    title: 'Catalisador de aquecimento rápido (banco 1): eficiência abaixo do limite',
    explanation:
      'O catalisador que fica mais perto do motor não está limpando os gases como deveria, pela comparação das sondas lambda.',
    causes: [
      'Catalisador desgastado ou danificado',
      'Sonda lambda com defeito',
      'Falha de combustão antiga que danificou o catalisador',
    ],
  },
  P0446: {
    title: 'Sistema de vapores do combustível (EVAP): problema no controle de respiro',
    explanation:
      'A central não conseguiu controlar direito a válvula de respiro do sistema que guarda os vapores do tanque.',
    causes: ['Válvula de respiro travada ou com defeito', 'Fio ou conector danificado'],
  },
  P0449: {
    title: 'Sistema de vapores do combustível (EVAP): problema no circuito da válvula de respiro',
    explanation: 'A central percebeu um problema elétrico na válvula de respiro do sistema EVAP.',
    causes: ['Válvula de respiro com defeito', 'Fio ou conector danificado'],
  },
  P0457: {
    title: 'Vazamento no sistema de vapores: tampa do tanque solta ou ausente',
    explanation:
      'A central detectou vazamento no sistema que guarda os vapores do tanque, do tipo que costuma vir da tampa do combustível.',
    causes: [
      'Tampa do tanque mal fechada',
      'Vedação da tampa ressecada',
      'Mangueira do EVAP solta',
    ],
  },
  P0461: {
    title: 'Sensor de nível de combustível: leitura fora do esperado',
    explanation:
      'A leitura do nível de combustível não muda como deveria com o consumo. O marcador do painel pode ficar errado.',
    causes: ['Boia do tanque com defeito', 'Mau contato no conector da boia'],
  },
  P0462: {
    title: 'Sensor de nível de combustível: sinal baixo',
    explanation: 'O sinal do sensor de nível do tanque está abaixo do possível.',
    causes: ['Boia com defeito', 'Fio em curto'],
  },
  P0463: {
    title: 'Sensor de nível de combustível: sinal alto',
    explanation: 'O sinal do sensor de nível do tanque está acima do possível.',
    causes: ['Boia com defeito', 'Fio rompido ou conector solto'],
  },
  P0480: {
    title: 'Ventoinha do radiador 1: problema no circuito de controle',
    explanation:
      'A central não consegue comandar direito a ventoinha que resfria o radiador. Fique de olho no marcador de temperatura.',
    causes: ['Relé ou fusível da ventoinha', 'Fio ou conector danificado', 'Motor da ventoinha'],
  },
  P0501: {
    title: 'Sensor de velocidade: leitura fora do esperado',
    explanation:
      'A velocidade informada pelo sensor não combina com as outras leituras do carro. O velocímetro pode oscilar.',
    causes: ['Sensor de velocidade com defeito', 'Fio ou conector com mau contato'],
  },
  P0532: {
    title: 'Sensor de pressão do gás do ar-condicionado: sinal baixo',
    explanation:
      'O sinal do sensor de pressão do ar-condicionado está baixo. O ar pode parar de gelar.',
    causes: [
      'Pouco gás no sistema (vazamento)',
      'Sensor com defeito',
      'Fio ou conector danificado',
    ],
  },
  P0533: {
    title: 'Sensor de pressão do gás do ar-condicionado: sinal alto',
    explanation: 'O sinal do sensor de pressão do ar-condicionado está acima do possível.',
    causes: ['Sensor com defeito', 'Excesso de gás no sistema', 'Fio ou conector danificado'],
  },
  P0601: {
    title: 'Central do motor: erro na memória interna',
    explanation:
      'A própria central do motor detectou um erro na conferência da sua memória interna.',
    causes: [
      'Problema interno da central',
      'Programação interrompida ou corrompida',
      'Alimentação instável da central',
    ],
  },
  P0603: {
    title: 'Central do motor: erro na memória de manutenção (KAM)',
    explanation:
      'A central perdeu os dados que guarda com a ignição desligada. Pode acontecer depois de desligar a bateria.',
    causes: [
      'Bateria desconectada ou descarregada há pouco',
      'Mau contato na alimentação da central',
      'Problema interno da central',
    ],
  },
  P0627: {
    title: 'Bomba de combustível: circuito de controle aberto ou com problema',
    explanation: 'A central não consegue comandar a bomba de combustível como deveria.',
    causes: ['Fio rompido ou conector solto', 'Relé ou módulo da bomba com defeito'],
  },
  P0641: {
    title: 'Tensão de referência dos sensores (A): circuito aberto ou com problema',
    explanation:
      'A central alimenta vários sensores com uma tensão de referência, e essa tensão está fora do normal. Vários sensores podem dar erro ao mesmo tempo.',
    causes: ['Sensor em curto puxando a referência', 'Chicote danificado', 'Problema na central'],
  },
  P0650: {
    title: 'Luz de injeção do painel: problema no circuito',
    explanation:
      'A central não consegue comandar direito a luz de injeção do painel. A luz pode não acender quando deveria.',
    causes: ['Lâmpada ou LED do painel', 'Fio ou conector danificado'],
  },
  P0705: {
    title: 'Câmbio: sensor da posição da alavanca com problema no circuito',
    explanation:
      'O módulo do câmbio não recebe um sinal válido de qual posição (P, R, N, D) está selecionada.',
    causes: ['Sensor (inibidor) desregulado ou com defeito', 'Fio ou conector danificado'],
  },
  P0710: {
    title: 'Câmbio: sensor de temperatura do óleo com problema no circuito',
    explanation: 'O módulo do câmbio não recebe um sinal válido da temperatura do óleo do câmbio.',
    causes: ['Sensor com defeito', 'Fio ou conector danificado'],
  },
  P0730: gearRatio('em uma das marchas'),
  P0731: gearRatio('na 1ª marcha'),
  P0732: gearRatio('na 2ª marcha'),
  P0733: gearRatio('na 3ª marcha'),
  P0734: gearRatio('na 4ª marcha'),
  P0750: shiftSolenoid('A'),
  P0755: shiftSolenoid('B'),
  P2096: {
    title: 'Ajuste de mistura depois do catalisador (banco 1): mistura pobre demais',
    explanation:
      'Pela sonda depois do catalisador, a central teve que corrigir a mistura além do limite porque está entrando ar demais ou combustível de menos.',
    causes: [
      'Vazamento no escapamento',
      'Sonda lambda com defeito',
      'Entrada de ar falso',
      'Pressão de combustível baixa',
    ],
  },
  P2097: {
    title: 'Ajuste de mistura depois do catalisador (banco 1): mistura rica demais',
    explanation:
      'Pela sonda depois do catalisador, a central teve que corrigir a mistura além do limite porque está entrando combustível demais.',
    causes: ['Sonda lambda com defeito', 'Bico injetor vazando', 'Catalisador com problema'],
  },
  P2135: {
    title: 'Corpo de borboleta: os dois sensores de posição não concordam',
    explanation:
      'O corpo de borboleta eletrônico tem dois sensores que precisam concordar. A diferença entre eles passou do limite, e o carro pode entrar em modo de emergência, com pouca força.',
    causes: [
      'Corpo de borboleta sujo ou com defeito',
      'Fio ou conector com mau contato',
      'Infiltração de água no conector',
    ],
  },
  P2138: {
    title: 'Pedal do acelerador: os dois sensores de posição não concordam',
    explanation:
      'O pedal eletrônico tem dois sensores que precisam concordar. A diferença entre eles passou do limite, e o carro pode entrar em modo de emergência, com pouca força.',
    causes: ['Pedal do acelerador com defeito', 'Fio ou conector com mau contato'],
  },
  P2187: {
    title: 'Mistura pobre em marcha lenta (banco 1)',
    explanation:
      'Com o motor em marcha lenta, a central precisa adicionar combustível além do limite. Costuma indicar entrada de ar falso.',
    causes: [
      'Entrada de ar falso (mangueira, junta do coletor)',
      'Válvula do respiro do cárter (PCV) com problema',
      'Pressão de combustível baixa',
    ],
  },
  P2188: {
    title: 'Mistura rica em marcha lenta (banco 1)',
    explanation: 'Com o motor em marcha lenta, a central precisa tirar combustível além do limite.',
    causes: [
      'Bico injetor vazando',
      'Pressão de combustível alta',
      'Válvula do canister travada aberta',
    ],
  },
  P2195: {
    title: 'Sonda lambda antes do catalisador: sinal preso em mistura pobre',
    explanation:
      'A sonda lambda antes do catalisador indica mistura pobre o tempo todo, mesmo quando a central corrige.',
    causes: [
      'Sonda lambda desgastada',
      'Entrada de ar falso',
      'Vazamento no escapamento antes da sonda',
    ],
  },
  P2196: {
    title: 'Sonda lambda antes do catalisador: sinal preso em mistura rica',
    explanation:
      'A sonda lambda antes do catalisador indica mistura rica o tempo todo, mesmo quando a central corrige.',
    causes: ['Sonda lambda contaminada', 'Bico injetor vazando', 'Pressão de combustível alta'],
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
