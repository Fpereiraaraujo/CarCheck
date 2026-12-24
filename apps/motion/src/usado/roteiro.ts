import { at, CUT, end, HIT, start } from './tempo';

/** Trecho 2D por cima do filme. */
export interface Cue { from: number; to: number; text: string; top: number }

const LOW = 1545, HIGH = 178;
/** Legendas só onde a letra 3D ainda não diz a mesma coisa. O SRT traz a narração inteira. */
export const CAPTIONS: Cue[] = [
  { from: start(0), to: at(0, 'só') - 0.04, text: 'Você compraria um carro', top: LOW },
  { from: at(0, 'só'), to: end(0) + 0.2, text: 'só pela aparência?', top: LOW },
  { from: at(1, 'não'), to: at(1, 'tudo') - 0.04, text: 'não significa que você conhece', top: LOW },
  { from: at(1, 'tudo'), to: end(1) + 0.1, text: 'tudo sobre ele.', top: LOW },
  { from: start(2), to: at(2, 'você') - 0.04, text: 'Com o RaioX Motor,', top: HIGH },
  { from: at(2, 'você'), to: end(2) + 0.15, text: 'você consulta falhas registradas,', top: HIGH },
  { from: start(3), to: at(3, 'disponíveis') - 0.04, text: 'acompanha os dados', top: HIGH },
  { from: at(3, 'disponíveis'), to: at(3, 'veículo') + 0.05, text: 'disponíveis do veículo', top: HIGH },
  { from: start(4), to: at(4, 'com') - 0.04, text: 'e entende o que merece atenção', top: LOW },
  { from: at(4, 'com'), to: end(4) + 0.25, text: 'com inteligência artificial.', top: LOW },
  { from: start(5), to: at(5, 'negociar') - 0.04, text: 'Mais informação para avaliar,', top: LOW },
  { from: at(5, 'negociar'), to: at(5, 'e') - 0.04, text: 'negociar', top: LOW },
  { from: at(5, 'tomar') - 0.1, to: end(5) + 0.2, text: 'e tomar sua decisão.', top: HIGH },
];

/** Avisos de honestidade: ficam nas duas versões, com ou sem legendas. */
export const NOTES: Cue[] = [
  { from: CUT.reveal + 0.6, to: CUT.inside - 0.6, text: 'Cena ilustrativa.', top: 1660 },
  { from: CUT.inside + 0.9, to: CUT.scanner - 0.4, text: 'Visualização ilustrativa. Códigos de exemplo.', top: 1660 },
  { from: CUT.scanner + 0.7, to: HIT.plug + 0.35, text: 'Scanner conceitual. Valores demonstrativos.', top: 1660 },
  { from: CUT.board + 0.5, to: CUT.ai - 0.4, text: 'Telas reais do app com dados demonstrativos. As leituras variam conforme o veículo.', top: 1690 },
  { from: at(4, 'merece'), to: CUT.decide - 0.3, text: 'Exemplo de explicação. São possíveis causas, não um diagnóstico.', top: 1660 },
  { from: CUT.decide + 0.4, to: CUT.closing - 0.25, text: 'Dados demonstrativos. FIPE é só uma referência de mercado. Não substitui a vistoria profissional.', top: 1690 },
];
