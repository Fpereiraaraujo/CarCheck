import { at, end, start } from '../audio/markers';
import { CUT } from '../audio/timeline';
import marca from '../theme/marca.json';

/** Trecho 2D por cima do filme. `dark` = texto escuro, para cenas claras. */
export interface Cue { from: number; to: number; text: string; dark?: boolean; top?: number; plate?: boolean }

/** Legendas só onde a letra 3D da cena ainda não diz a mesma coisa. O SRT traz a narração inteira. */
export const CAPTIONS: Cue[] = [
  { from: start(1), to: at(1, 'mesmo') - 0.05, text: 'Mas será que conhece', dark: true },
  { from: at(1, 'acontece') + 0.12, to: end(1) + 0.1, text: 'mesmo o que acontece dentro dele?', dark: true },
  { from: start(6), to: at(6, 'que') - 0.05, text: 'Seu carro tem informações' },
  { from: start(7), to: at(7, 'esses') + 0.1, text: `O ${marca.nome} transforma esses dados`, dark: true },
  { from: start(8), to: end(8) + 0.25, text: 'Veja seu veículo por dentro,' },
  { from: start(9), to: at(9, 'em') + 0.05, text: 'acompanhe informações', dark: true },
  { from: start(10), to: at(10, 'com') - 0.05, text: 'e entenda possíveis falhas' },
  { from: at(10, 'com'), to: end(10) + 0.3, text: 'com inteligência artificial.' },
  { from: start(11), to: at(11, 'começa') - 0.05, text: 'Porque cuidar do seu carro' },
  { from: at(11, 'começa'), to: at(11, 'o') - 0.03, text: 'começa por entender' },
  { from: at(11, 'o'), to: end(11) + 0.1, text: 'o que acontece com ele.' },
];

/** Avisos de honestidade: ficam nas duas versões, com ou sem legendas. */
export const NOTES: Cue[] = [
  { from: at(3, 'rotação'), to: CUT.hidden - 0.2, text: 'Animação ilustrativa. Código de exemplo.' },
  { from: CUT.hidden + 0.3, to: CUT.scanner - 0.6, text: 'Valores demonstrativos.', top: 225 },
  { from: CUT.scanner + 0.4, to: CUT.xray - 0.65, text: 'Scanner conceitual. Valores demonstrativos.', dark: true, top: 1650 },
  { from: CUT.xray + 0.2, to: CUT.live - 0.1, text: 'Raio-X com exemplo simulado.' },
  { from: CUT.live + 0.5, to: CUT.ai - 0.15, text: 'Dados demonstrativos. As leituras variam conforme o veículo.', dark: true, top: 424, plate: true },
  { from: CUT.ai + 0.7, to: CUT.closing - 0.1, text: 'Possíveis causas, não é diagnóstico. Não substitui um mecânico.', top: 1626, plate: true },
  { from: CUT.closing + 0.3, to: at(11, 'entender') + 0.25, text: 'Imagens e valores demonstrativos.' },
];
