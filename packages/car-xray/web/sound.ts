import { FIRING_ORDERS } from '../src/cycle';
import type { CylinderCount } from '../src/vehicle';
import { ENGINE_LOOPS } from './engineLoops.generated';

/**
 * Som do motor feito de gravações reais em domínio público (origem em `assets/README.md`).
 * Cada trecho repete em volta de uma rotação; entre dois trechos a tela mistura os vizinhos,
 * então a gravação quase não é esticada.
 */
export interface EngineLoop {
  /** Rotação do trecho, para um motor de quatro cilindros. */
  rpm: number;
  /** Ciclos completos no trecho: sempre múltiplo de 3, para valer também com três cilindros. */
  cycles: number;
  seconds: number;
  /** Folga antes do trecho, para o corte do MP3 não aparecer na emenda. */
  lead: number;
  gain: number;
  mp3: string;
}

/** Quanto do som sobra na vez do cilindro que não queima. */
const DEAD = 0.22;
const RECORDED_CYLINDERS = 4;
const FADE_MS = 500;

/** Peso de cada trecho na rotação pedida: só os dois vizinhos soam, com volume constante. */
export function loopWeights(rpm: number, anchors: readonly number[]): number[] {
  const last = anchors.length - 1;
  const at = Math.min(anchors[last] ?? rpm, Math.max(anchors[0] ?? rpm, rpm));
  const next = Math.max(
    1,
    anchors.findIndex((a) => a >= at),
  );
  const low = anchors[next - 1] ?? at;
  const t = Math.log(at / low) / Math.log((anchors[next] ?? at) / low);
  return anchors.map((_, i) =>
    i === next ? Math.sin((t * Math.PI) / 2) : i === next - 1 ? Math.cos((t * Math.PI) / 2) : 0,
  );
}

/** Abaixa a vez de um cilindro em todos os ciclos: o mesmo tropeço que se ouve no carro. */
export function muteFirings(
  data: Float32Array,
  start: number,
  length: number,
  cycles: number,
  misfire: readonly number[],
  count: CylinderCount,
): void {
  const firings = cycles * RECORDED_CYLINDERS;
  const dead = FIRING_ORDERS[count].map((cylinder) => misfire.includes(cylinder));
  if (!dead.some(Boolean)) return;
  for (let i = 0; i < data.length; i++) {
    const at = ((i - start) / length) * firings + firings;
    const near = Math.round(at);
    if (!dead[near % count]) continue;
    const edge = Math.cos((at - near) * Math.PI) ** 0.5;
    data[i] = (data[i] ?? 0) * (1 - (1 - DEAD) * edge);
  }
}

function decode(ctx: BaseAudioContext, base64: string): Promise<AudioBuffer> {
  const text = atob(base64);
  return ctx.decodeAudioData(Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer);
}

export interface Voice {
  out: GainNode;
  retune: (misfire: readonly number[], count: CylinderCount) => void;
  update: (rpm: number, throttle: number | null, at: number, glide: number) => void;
}

/** Monta o motor em qualquer contexto de áudio; o mesmo caminho serve para gravar em teste. */
export async function buildVoice(ctx: BaseAudioContext): Promise<Voice> {
  const buffers = await Promise.all(ENGINE_LOOPS.map((l) => decode(ctx, l.mp3)));
  const out = ctx.createGain();
  out.gain.value = 0;
  const tone = ctx.createBiquadFilter();
  tone.type = 'highshelf';
  tone.frequency.value = 900;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -12;
  limit.ratio.value = 4;
  tone.connect(out).connect(limit).connect(ctx.destination);
  const gains = ENGINE_LOOPS.map(() => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(tone);
    return g;
  });
  const anchors = ENGINE_LOOPS.map((l) => l.rpm);
  let sources: AudioBufferSourceNode[] = [];
  let cylinders: CylinderCount = 4;
  let last = anchors[0] ?? 800;
  // Três cilindros queimam menos vezes por volta: a cadência cai na mesma proporção.
  const cadence = () => (last * cylinders) / RECORDED_CYLINDERS;

  return {
    out,
    retune(misfire, count) {
      cylinders = count;
      for (const s of sources) s.stop();
      sources = ENGINE_LOOPS.map((loop, i) => {
        const from = buffers[i] as AudioBuffer;
        const buffer = ctx.createBuffer(1, from.length, from.sampleRate);
        const data = from.getChannelData(0).slice();
        const { sampleRate } = from;
        muteFirings(data, loop.lead * sampleRate, loop.seconds * sampleRate, loop.cycles, misfire, count); // prettier-ignore
        buffer.copyToChannel(data, 0);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = loop.lead;
        source.loopEnd = loop.lead + loop.seconds;
        source.playbackRate.value = cadence() / loop.rpm;
        source.connect(gains[i] as GainNode);
        source.start(0, loop.lead);
        return source;
      });
    },
    update(rpm, throttle, at, glide) {
      last = rpm;
      const now = cadence();
      const speed = Math.min(1, Math.max(0, (rpm - 800) / 3300));
      const load = Math.min(1, Math.max(speed * 0.6, ((throttle ?? 0) - 12) / 40));
      const weights = loopWeights(now, anchors);
      ENGINE_LOOPS.forEach((loop, i) => {
        sources[i]?.playbackRate.setTargetAtTime(now / loop.rpm, at, glide);
        gains[i]?.gain.setTargetAtTime((weights[i] ?? 0) * loop.gain, at, glide);
      });
      tone.gain.setTargetAtTime(load * 5 - 2, at, glide);
      out.gain.setTargetAtTime(1.2 + load * 1.1, at, glide);
    },
  };
}

/** Liga, desliga e acompanha a rotação lida (ou simulada) na tela. */
export class EngineSound {
  private ctx: AudioContext | null = null;
  private voice: Voice | null = null;
  private key = '';
  private wanted: (() => void) | null = null;
  private rest: ReturnType<typeof setTimeout> | undefined;

  set(
    on: boolean,
    rpm: number | null,
    throttle: number | null,
    misfire: readonly number[],
    count: CylinderCount,
  ): void {
    if (!on || rpm === null || rpm <= 0) {
      // Chega a cada leitura: já desligado, não há o que refazer.
      if (!this.wanted) return;
      this.wanted = null;
      if (this.ctx) this.voice?.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      // Mudo, o canal de áudio continuaria aberto gastando bateria: fecha depois de baixar.
      this.rest = setTimeout(() => this.suspend(), FADE_MS);
      return;
    }
    clearTimeout(this.rest);
    this.wanted = () => {
      const { ctx, voice } = this;
      if (!ctx || !voice) return;
      const key = `${count}:${misfire.join()}`;
      if (key !== this.key) {
        voice.retune(misfire, count);
        this.key = key;
      }
      // As leituras chegam em degraus; o motor de verdade desliza entre elas.
      voice.update(rpm, throttle, ctx.currentTime, 0.16);
    };
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      // Os trechos levam um instante para abrir. Desligado nesse meio-tempo, fica quieto.
      void buildVoice(ctx).then((voice) => {
        if (this.ctx !== ctx) return;
        this.voice = voice;
        this.wanted?.();
      });
    }
    void this.ctx.resume();
    this.wanted();
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    if (this.wanted) void this.ctx?.resume();
  }

  dispose(): void {
    clearTimeout(this.rest);
    void this.ctx?.close();
    this.ctx = null;
    this.voice = null;
    this.wanted = null;
    this.key = '';
  }
}
