import type { PartId, XrayExample } from '@carcheck/car-xray';

/** Nome e função de cada peça do Raio-X, em uma frase curta. Ainda não revisado por mecânico. */
export const XRAY_PARTS: Record<PartId, { name: string; role: string }> = {
  cyl1: { name: 'Cilindro 1', role: 'A vela solta a faísca que queima a mistura neste cilindro.' },
  cyl2: { name: 'Cilindro 2', role: 'A vela solta a faísca que queima a mistura neste cilindro.' },
  cyl3: { name: 'Cilindro 3', role: 'A vela solta a faísca que queima a mistura neste cilindro.' },
  cyl4: { name: 'Cilindro 4', role: 'A vela solta a faísca que queima a mistura neste cilindro.' },
  inj1: { name: 'Bico injetor 1', role: 'Borrifa o combustível do cilindro 1.' },
  inj2: { name: 'Bico injetor 2', role: 'Borrifa o combustível do cilindro 2.' },
  inj3: { name: 'Bico injetor 3', role: 'Borrifa o combustível do cilindro 3.' },
  inj4: { name: 'Bico injetor 4', role: 'Borrifa o combustível do cilindro 4.' },
  engine: { name: 'Motor', role: 'A queima empurra os pistões, que giram o virabrequim.' },
  camshaft: { name: 'Comando', role: 'Abre e fecha as válvulas na hora certa.' },
  camSensor: { name: 'Sensor do comando', role: 'Diz à central a posição das válvulas.' },
  crankSensor: { name: 'Sensor de rotação', role: 'Diz à central a posição e o giro do motor.' },
  knockSensor: { name: 'Sensor de detonação', role: 'Escuta se o motor está “batendo pino”.' },
  intake: { name: 'Coletor de admissão', role: 'Reparte o ar entre os quatro cilindros.' },
  throttle: { name: 'Borboleta', role: 'Abre quando você acelera e deixa o ar entrar.' },
  airFilter: { name: 'Filtro de ar', role: 'Segura a poeira. O sensor de ar fica logo na saída.' },
  exhaust: { name: 'Coletor de escape', role: 'Junta os gases que saem dos cilindros.' },
  o2Front: { name: 'Sonda lambda 1', role: 'Mede se a mistura está rica ou pobre.' },
  o2Rear: { name: 'Sonda lambda 2', role: 'Confere se o catalisador está limpando os gases.' },
  catalyst: { name: 'Catalisador', role: 'Transforma os gases tóxicos antes do escapamento.' },
  muffler: { name: 'Silencioso', role: 'Abafa o barulho do escapamento.' },
  radiator: { name: 'Radiador', role: 'Esfria a água que passou pelo motor.' },
  thermostat: {
    name: 'Termostato',
    role: 'Libera a água para o radiador quando o motor esquenta.',
  },
  waterPump: { name: 'Bomba d’água', role: 'Faz a água circular pelo motor.' },
  battery: { name: 'Bateria', role: 'Dá a partida e segura a parte elétrica.' },
  alternator: { name: 'Alternador', role: 'Recarrega a bateria com o motor ligado.' },
  gearbox: { name: 'Câmbio', role: 'Leva a força do motor até as rodas.' },
  fuelTank: { name: 'Tanque', role: 'Guarda o combustível. A bomba fica dentro dele.' },
  evap: { name: 'Cânister', role: 'Guarda o vapor do tanque para não ir para o ar.' },
  ecu: {
    name: 'Central do motor',
    role: 'O computador que controla tudo e acende a luz do painel.',
  },
  obdPort: { name: 'Tomada OBD2', role: 'É aqui que o scanner encaixa.' },
  pedal: { name: 'Pedal do acelerador', role: 'Um sensor diz à central quanto você pisou.' },
  airbag: { name: 'Airbag do volante', role: 'Infla em uma batida forte.' },
  abs: { name: 'Módulo do ABS', role: 'Evita que as rodas travem na freada.' },
  wheels: { name: 'Rodas e freios', role: 'Os sensores daqui medem a velocidade.' },
};

export const XRAY_EXAMPLE_LABELS: Record<XrayExample['id'], string> = {
  normal: 'Tudo normal',
  misfire: 'Cilindro 3 falhando',
  overheat: 'Motor esquentando',
  battery: 'Bateria sem carga',
  catalyst: 'Catalisador',
};
