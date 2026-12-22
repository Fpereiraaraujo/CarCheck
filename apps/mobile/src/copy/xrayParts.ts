import type {
  BodyType,
  PartId,
  Quality,
  SimulationId,
  SystemId,
  XrayReading,
} from '@carcheck/car-xray';

export interface PartCopy {
  name: string;
  /** O que faz, em uma frase curta. */
  role: string;
  /** Sinais comuns quando a peça tem problema. Orientação geral, não diagnóstico. */
  signs: string;
}

const cylinder = (n: number): PartCopy => ({
  name: `Cilindro ${n}`,
  role: 'A bobina manda a energia e a vela solta a faísca que queima a mistura aqui.',
  signs: 'Motor tremendo, perda de força e gasto maior de combustível.',
});
const injector = (n: number): PartCopy => ({
  name: `Bico injetor ${n}`,
  role: `Borrifa o combustível do cilindro ${n}.`,
  signs: 'Marcha lenta irregular, falhas ao acelerar ou partida difícil.',
});

/** Textos de cada peça do Raio-X. Ainda não revisados por mecânico. */
export const XRAY_PARTS: Record<PartId, PartCopy> = {
  cyl1: cylinder(1),
  cyl2: cylinder(2),
  cyl3: cylinder(3),
  cyl4: cylinder(4),
  engine: {
    name: 'Bloco do motor',
    role: 'É a estrutura que segura os cilindros. A queima ali dentro empurra os pistões.',
    signs: 'Barulho de metal batendo, fumaça ou vazamento de óleo.',
  },
  head: {
    name: 'Cabeçote',
    role: 'Fecha os cilindros por cima e abriga as válvulas e o comando.',
    signs: 'Água e óleo misturados, fumaça branca ou motor esquentando.',
  },
  pistons: {
    name: 'Pistões',
    role: 'Sobem e descem com a queima e transformam essa força em movimento.',
    signs: 'Fumaça azulada, óleo baixando e perda de força.',
  },
  rods: {
    name: 'Bielas',
    role: 'Ligam cada pistão ao virabrequim.',
    signs: 'Batida forte vinda de baixo do motor. Pede avaliação na hora.',
  },
  crankshaft: {
    name: 'Virabrequim',
    role: 'Transforma o sobe e desce dos pistões em giro para o câmbio.',
    signs: 'Batida grave que acompanha a rotação ou luz do óleo acesa.',
  },
  camshaft: {
    name: 'Comando de válvulas',
    role: 'Abre e fecha as válvulas na hora certa. A corrente ou correia liga ele ao virabrequim.',
    signs: 'Barulho de corrente na partida, motor fraco ou falhando.',
  },
  valves: {
    name: 'Válvulas',
    role: 'São as portas do cilindro: uma deixa a mistura entrar, a outra deixa a fumaça sair.',
    signs: 'Tique-taque no topo do motor e perda de força.',
  },
  oilPan: {
    name: 'Cárter e óleo',
    role: 'Guarda o óleo que lubrifica o motor. O sensor de pressão vigia se ele chega às peças.',
    signs: 'Luz vermelha do óleo, mancha no chão ou nível baixando.',
  },
  camSensor: {
    name: 'Sensor do comando',
    role: 'Diz à central a posição das válvulas.',
    signs: 'Partida demorada ou motor apagando sozinho.',
  },
  crankSensor: {
    name: 'Sensor de rotação',
    role: 'Diz à central a posição e o giro do motor. Sem ele o motor não pega.',
    signs: 'Motor que não pega ou apaga do nada.',
  },
  knockSensor: {
    name: 'Sensor de detonação',
    role: 'Escuta se o motor está “batendo pino” e ajuda a central a corrigir a faísca.',
    signs: 'Barulho metálico em subida ou motor mais fraco.',
  },
  airFilter: {
    name: 'Filtro de ar',
    role: 'Segura a poeira antes de o ar entrar no motor.',
    signs: 'Motor preso, consumo maior e filtro visivelmente sujo.',
  },
  mafSensor: {
    name: 'Sensor de ar da admissão',
    role: 'Mede o ar que entra e a temperatura dele, para a central acertar a mistura.',
    signs: 'Marcha lenta instável, engasgos e consumo alto.',
  },
  turbo: {
    name: 'Turbo',
    role: 'Usa os gases do escapamento para empurrar mais ar para dentro do motor.',
    signs: 'Perda de força, assobio diferente ou fumaça azulada.',
  },
  throttle: {
    name: 'Borboleta',
    role: 'É a lâmina que abre quando você acelera e deixa o ar entrar.',
    signs: 'Marcha lenta oscilando ou acelerador sem resposta.',
  },
  intake: {
    name: 'Coletor de admissão',
    role: 'Reparte o ar entre os cilindros.',
    signs: 'Chiado de ar e marcha lenta alta, quando entra ar por uma fresta.',
  },
  mapSensor: {
    name: 'Sensor de pressão do ar',
    role: 'Mede a pressão dentro do coletor para a central saber o esforço do motor.',
    signs: 'Consumo alto, fumaça escura ou falta de força.',
  },
  fuelTank: {
    name: 'Tanque',
    role: 'Guarda o combustível. A boia dele alimenta o marcador do painel.',
    signs: 'Marcador errado ou cheiro de combustível.',
  },
  fuelPump: {
    name: 'Bomba de combustível',
    role: 'Fica dentro do tanque e manda o combustível com pressão para o motor.',
    signs: 'Partida difícil, motor falhando em subida ou zumbido no tanque.',
  },
  fuelFilter: {
    name: 'Filtro de combustível',
    role: 'Segura a sujeira antes que ela chegue aos bicos.',
    signs: 'Engasgos ao acelerar e falta de força.',
  },
  fuelLine: {
    name: 'Linha de combustível',
    role: 'Leva o combustível do tanque até os bicos injetores.',
    signs: 'Cheiro de combustível ou mancha embaixo do carro. Não ligue o motor.',
  },
  inj1: injector(1),
  inj2: injector(2),
  inj3: injector(3),
  inj4: injector(4),
  evap: {
    name: 'Cânister',
    role: 'Guarda o vapor do tanque para ele não ir para o ar.',
    signs: 'Cheiro de combustível e luz de injeção acesa, sem mudar o jeito de andar.',
  },
  radiator: {
    name: 'Radiador',
    role: 'Esfria o líquido que passou pelo motor.',
    signs: 'Temperatura subindo e líquido baixando ou vazando.',
  },
  fan: {
    name: 'Ventoinha',
    role: 'Puxa ar pelo radiador quando o carro está parado ou devagar.',
    signs: 'Motor esquentando no trânsito e esfriando na estrada.',
  },
  reservoir: {
    name: 'Reservatório de água',
    role: 'Guarda a sobra do líquido e mostra o nível. Só abra com o motor frio.',
    signs: 'Nível baixando com frequência ou líquido com cor de ferrugem.',
  },
  hoses: {
    name: 'Mangueiras de água',
    role: 'Levam o líquido entre o motor e o radiador.',
    signs: 'Mangueira inchada, ressecada ou com marca de vazamento.',
  },
  waterPump: {
    name: 'Bomba d’água',
    role: 'Faz o líquido circular pelo motor.',
    signs: 'Vazamento perto da correia, ruído ou motor esquentando.',
  },
  thermostat: {
    name: 'Termostato',
    role: 'Libera o líquido para o radiador quando o motor esquenta.',
    signs: 'Motor que esquenta demais ou demora muito para esquentar.',
  },
  coolantSensor: {
    name: 'Sensor de temperatura',
    role: 'Diz à central e ao painel a temperatura do motor.',
    signs: 'Ponteiro errado, ventoinha ligada direto ou consumo alto.',
  },
  exhaust: {
    name: 'Coletor de escape',
    role: 'Junta os gases que saem dos cilindros.',
    signs: 'Barulho de escapamento furado perto do motor.',
  },
  o2Front: {
    name: 'Sonda lambda 1',
    role: 'Mede o oxigênio dos gases e diz se a mistura está rica ou pobre.',
    signs: 'Consumo alto, cheiro forte no escapamento e luz de injeção.',
  },
  catalyst: {
    name: 'Catalisador',
    role: 'Transforma os gases tóxicos antes de eles saírem.',
    signs: 'Perda de força, cheiro de enxofre ou chocalho embaixo do carro.',
  },
  o2Rear: {
    name: 'Sonda lambda 2',
    role: 'Confere se o catalisador está limpando os gases.',
    signs: 'Quase sempre só a luz de injeção.',
  },
  exhaustPipe: {
    name: 'Tubo de escapamento',
    role: 'Leva os gases até a traseira do carro.',
    signs: 'Barulho alto, vibração ou cheiro de gás dentro do carro.',
  },
  muffler: {
    name: 'Silencioso',
    role: 'Abafa o barulho do escapamento.',
    signs: 'Barulho mais alto e ferrugem aparente.',
  },
  battery: {
    name: 'Bateria',
    role: 'Dá a partida e segura a parte elétrica.',
    signs: 'Partida pesada, luzes fracas e estalo ao virar a chave.',
  },
  alternator: {
    name: 'Alternador',
    role: 'Recarrega a bateria com o motor ligado.',
    signs: 'Luz da bateria acesa e faróis oscilando.',
  },
  belt: {
    name: 'Correia de acessórios',
    role: 'Leva o giro do motor para o alternador e a bomba d’água.',
    signs: 'Chiado ao ligar o carro e trincas na borracha.',
  },
  starter: {
    name: 'Motor de partida',
    role: 'Gira o motor até ele pegar.',
    signs: 'Só um estalo ao virar a chave, com as luzes fortes.',
  },
  ecu: {
    name: 'Central do motor',
    role: 'É o computador que lê os sensores, comanda o motor e acende a luz do painel.',
    signs: 'Várias falhas sem relação entre si. Costuma ser a última suspeita, depois dos fios.',
  },
  harness: {
    name: 'Chicote elétrico',
    role: 'São os fios que ligam sensores, bateria e central.',
    signs: 'Defeito que vai e volta, principalmente com chuva ou buraco.',
  },
  obdPort: {
    name: 'Tomada OBD2',
    role: 'É aqui que o scanner encaixa.',
    signs: 'Scanner que não liga ou não conversa com o carro.',
  },
  pedal: {
    name: 'Pedal do acelerador',
    role: 'Um sensor diz à central quanto você pisou.',
    signs: 'Carro sem resposta ao acelerar ou limitado a baixa velocidade.',
  },
  airbag: {
    name: 'Airbag do volante',
    role: 'Infla em uma batida forte. Quem cuida dele é um módulo próprio.',
    signs: 'Luz do airbag acesa. Pede oficina especializada.',
  },
  gearbox: {
    name: 'Câmbio',
    role: 'Leva a força do motor até as rodas, na marcha certa.',
    signs: 'Trancos, demora para engatar ou motor girando sem o carro andar.',
  },
  clutch: {
    name: 'Embreagem ou conversor',
    role: 'Liga e desliga o motor do câmbio. No automático, quem faz isso é o conversor de torque.',
    signs: 'Patinação, cheiro de queimado ou tremor ao sair.',
  },
  differential: {
    name: 'Diferencial',
    role: 'Deixa uma roda girar mais que a outra nas curvas.',
    signs: 'Zunido que muda com a velocidade ou estalo em curva.',
  },
  halfShafts: {
    name: 'Semieixos',
    role: 'Levam a força do câmbio para as rodas da frente.',
    signs: 'Estalos ao virar o volante todo e graxa perto da roda.',
  },
  wheels: {
    name: 'Rodas e pneus',
    role: 'São o único contato do carro com o chão.',
    signs: 'Desgaste torto, vibração no volante ou carro puxando.',
  },
  brakes: {
    name: 'Freios',
    role: 'As pastilhas apertam os discos para o carro parar.',
    signs: 'Chiado, vibração ao frear ou pedal baixo. Pede revisão na hora.',
  },
  wheelSensors: {
    name: 'Sensores de roda',
    role: 'Medem o giro de cada roda para o ABS.',
    signs: 'Luz do ABS acesa.',
  },
  abs: {
    name: 'Módulo do ABS',
    role: 'Evita que as rodas travem na freada.',
    signs: 'Luz do ABS acesa. O freio comum costuma continuar funcionando.',
  },
  suspension: {
    name: 'Suspensão',
    role: 'Molas e amortecedores seguram o carro firme no chão.',
    signs: 'Batida seca em buraco e carro balançando depois de lombada.',
  },
};

export const XRAY_SYSTEMS: Record<SystemId, { name: string; short: string; role: string }> = {
  engine: { name: 'Motor', short: 'Motor', role: 'Queima a mistura e faz o carro andar.' },
  air: { name: 'Entrada de ar', short: 'Ar', role: 'Limpa, mede e leva o ar até o motor.' },
  fuel: {
    name: 'Combustível',
    short: 'Combustível',
    role: 'Leva o combustível do tanque até os cilindros.',
  },
  cooling: {
    name: 'Arrefecimento',
    short: 'Água',
    role: 'Mantém o motor na temperatura certa.',
  },
  exhaust: {
    name: 'Escapamento',
    short: 'Escape',
    role: 'Limpa os gases e leva para fora.',
  },
  electrical: {
    name: 'Elétrica',
    short: 'Elétrica',
    role: 'Dá a partida, carrega a bateria e liga os sensores.',
  },
  transmission: { name: 'Transmissão', short: 'Câmbio', role: 'Leva a força até as rodas.' },
  chassis: {
    name: 'Freios e suspensão',
    short: 'Rodas',
    role: 'Param o carro e seguram ele no chão.',
  },
};

/** O que ajuda a confirmar um problema em cada sistema, antes de trocar qualquer coisa. */
export const XRAY_CHECKS: Record<SystemId, string> = {
  engine: 'Testar vela, bobina e compressão do cilindro antes de trocar peças.',
  air: 'Olhar mangueiras, conexões e filtro, e comparar a leitura do sensor.',
  fuel: 'Medir a pressão do combustível e testar os bicos.',
  cooling: 'Conferir o nível com o motor frio, vazamentos e se a ventoinha liga.',
  exhaust: 'Procurar vazamento no escapamento e ver o sinal das sondas.',
  electrical: 'Testar bateria e alternador e olhar conectores e aterramento.',
  transmission: 'Conferir nível e estado do óleo e ler o módulo do câmbio.',
  chassis: 'Erguer o carro e inspecionar. A leitura do motor não cobre este sistema.',
};

export const XRAY_SIMULATIONS: Record<SimulationId, { name: string; what: string }> = {
  normal: {
    name: 'Tudo normal',
    what: 'Motor em marcha lenta, aquecido e sem código de falha.',
  },
  misfire: {
    name: 'Cilindro 3 falhando',
    what: 'O cilindro 3 perde a queima: o motor treme e o ritmo do som muda.',
  },
  overheat: {
    name: 'Motor esquentando',
    what: 'O líquido passa de 110 °C e o circuito fica vermelho.',
  },
  battery: {
    name: 'Bateria sem carga',
    what: 'A tensão cai para menos de 12 V com o motor ligado: o alternador não carrega.',
  },
  catalyst: {
    name: 'Catalisador',
    what: 'A segunda sonda percebe que os gases saem quase como entraram.',
  },
  lean: {
    name: 'Mistura pobre',
    what: 'Entra ar demais. A central tenta compensar com mais combustível.',
  },
  rich: {
    name: 'Mistura rica',
    what: 'Sobra combustível. A central tenta compensar tirando.',
  },
  sensor: {
    name: 'Sensor com defeito',
    what: 'O sensor de temperatura para de fazer sentido e a leitura deixa de valer.',
  },
  lowFuel: {
    name: 'Pouco combustível',
    what: 'O tanque está quase vazio. Isso não gera código de falha.',
  },
};

export const XRAY_READINGS: Record<XrayReading, string> = {
  ENGINE_RPM: 'Rotação',
  VEHICLE_SPEED: 'Velocidade',
  COOLANT_TEMP: 'Temperatura',
  ENGINE_LOAD: 'Carga do motor',
  THROTTLE_POS: 'Borboleta',
  CONTROL_MODULE_VOLTAGE: 'Bateria',
  FUEL_LEVEL: 'Tanque',
  INTAKE_AIR_TEMP: 'Ar que entra',
  INTAKE_PRESSURE: 'Pressão do ar',
  MAF_FLOW: 'Fluxo de ar',
  TIMING_ADVANCE: 'Avanço da faísca',
  SHORT_FUEL_TRIM_1: 'Mistura agora',
  LONG_FUEL_TRIM_1: 'Mistura média',
  BARO_PRESSURE: 'Pressão externa',
};

export const XRAY_BODIES: Record<BodyType, string> = {
  sedan: 'Sedã',
  hatch: 'Hatch',
  suv: 'SUV',
  pickup: 'Picape',
  van: 'Utilitário',
};

export const XRAY_QUALITIES: Record<Quality, string> = {
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
};
