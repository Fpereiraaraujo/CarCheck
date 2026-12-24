import M from './marcadores.json';

/** Tempos da campanha 03. Tudo sai da narração: trocou a voz, rode ferramentas/usado/voz.py e o filme acompanha. */
const PHRASES = M.frases as { inicio: number; fim: number; palavras: [string, number, number][] }[];

/** Início da palavra que começa com `w` na frase `i`. */
export function at(i: number, w: string): number {
  const hit = PHRASES[i]?.palavras.find((p) => p[0].toLowerCase().startsWith(w.toLowerCase()));
  if (!hit) throw new Error(`marcador ausente: frase ${i}, "${w}"`);
  return hit[1];
}
export const start = (i: number) => PHRASES[i]!.inicio;
export const end = (i: number) => PHRASES[i]!.fim;

export const FPS = 30;
export const DURATION = M.duracao;
export const FRAMES = Math.round(DURATION * FPS);

/** Cortes em meio compasso de 120 bpm, sempre um pouco antes da frase da cena. */
const beat = (t: number) => Math.floor(t * 2) / 2;
export const CUT = {
  hook: 0,
  reveal: beat(start(1)),
  inside: beat(end(1) + 0.4),
  scanner: beat(start(2)),
  board: beat(start(3)),
  ai: beat(start(4)),
  decide: beat(start(5)),
  closing: beat(start(6)),
  end: DURATION,
} as const;
export type SceneId = Exclude<keyof typeof CUT, 'end'>;
export const ORDER: SceneId[] = ['hook', 'reveal', 'inside', 'scanner', 'board', 'ai', 'decide', 'closing'];
export const sceneAt = (t: number): SceneId => [...ORDER].reverse().find((id) => t >= CUT[id] - 1e-6) ?? 'hook';
/** Encaixe do scanner, entrada na porta OBD2, encaixe da carroceria e assinatura. */
export const HIT = { snap: beat(at(2, 'falhas')), plug: beat(at(2, 'falhas')) + 0.5, body: beat(at(6, 'comprar')) + 0.5, logo: beat(start(7) + 0.1) } as const;
