import M from './marcadores.json';

/** Marcadores da narração: cada animação ancorada numa palavra lê o tempo daqui. */
export const PHRASES = M.frases as { inicio: number; fim: number; palavras: [string, number, number][] }[];
export const DURATION = M.duracao;

/** Início da palavra que começa com `w` na frase `i`. */
export function at(i: number, w: string): number {
  const hit = PHRASES[i]?.palavras.find((p) => p[0].toLowerCase().startsWith(w.toLowerCase()));
  if (!hit) throw new Error(`marcador ausente: frase ${i}, "${w}"`);
  return hit[1];
}
export const start = (i: number) => PHRASES[i]!.inicio;
export const end = (i: number) => PHRASES[i]!.fim;
