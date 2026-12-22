import { FIRING_ORDERS } from '../src/cycle';
import type { CylinderCount } from '../src/vehicle';

/**
 * Som ilustrativo do motor, sem gravação de terceiros. Dois cuidados evitam o tom robótico:
 * nenhum ciclo é igual ao outro (a queima real varia em força e tempo) e só a cadência acompanha
 * a rotação. O timbre do escapamento, que é um tubo de tamanho fixo, não sobe junto.
 */
const BASE_RPM = 1500;
/** Ciclos diferentes antes de repetir: ~5 s em marcha lenta. */
const CYCLES = 32;
/** Volume final: os picos ficam abaixo do limite, sem estourar no alto-falante. */
export const OUT = 0.32;

/** Sorteio com semente: o mesmo motor soa igual em todo aparelho e nos testes. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const samples = (length: number) => new Float32Array(new ArrayBuffer(length * 4));

/** Cada cilindro tem um caminho próprio até o coletor: é o que dá o ronco, e não um zumbido. */
const CYLINDER_LEVEL = [1, 0.8, 0.88, 0.95];
const CYLINDER_LATE = [0, 0.016, 0.01, 0.004];
/** O cilindro sem queima ainda empurra ar, bem mais fraco. */
const DEAD = 0.1;

/** Pulsos de pressão na saída dos cilindros, ao longo de vários ciclos que se emendam. */
export function exhaustPulses(
  rate: number,
  misfire: readonly number[],
  count: CylinderCount = 4,
  cycles = CYCLES,
): Float32Array<ArrayBuffer> {
  const next = random(count);
  const cycle = Math.round((rate * 120) / BASE_RPM);
  const out = samples(cycle * cycles);
  const span = cycle / 4;
  for (let c = 0; c < cycles; c++) {
    // A marcha lenta respira: a cadência adianta e atrasa devagar, e fecha onde começou.
    const drift =
      0.03 * Math.sin((c / cycles) * 4 * Math.PI) * Math.sin((c / cycles) * 14 * Math.PI);
    FIRING_ORDERS[count].forEach((cylinder, turn) => {
      const strength = 1 + (next() - 0.5) * 0.36;
      const late = (CYLINDER_LATE[cylinder - 1] ?? 0) + (next() - 0.5) * 0.007 + drift;
      const level = (CYLINDER_LEVEL[cylinder - 1] ?? 1) * strength;
      const gain = misfire.includes(cylinder) ? DEAD : level;
      const start = Math.round((c + turn / count + late) * cycle);
      const length = Math.round(span * 1.6);
      let hiss = 0;
      for (let i = 0; i < length; i++) {
        const x = i / span;
        // Abre a válvula: sopro rápido, depois o vácuo que volta pelo tubo.
        const rise = 1 - Math.exp(-x * 45);
        const blow = rise * Math.exp(-x * 10);
        const pull = 0.34 * Math.exp(-(((x - 0.62) / 0.2) ** 2));
        const fade = Math.min(1, (length - i) / (span * 0.2));
        hiss += (next() * 2 - 1 - hiss) * 0.45;
        const at = (start + i + out.length) % out.length;
        out[at] = (out[at] ?? 0) + gain * fade * (blow - pull + hiss * blow * 0.55);
      }
    });
  }
  return out;
}

/** Válvulas e comando: batidas secas e irregulares, ouvidas sobretudo em marcha lenta. */
export function valveTicks(
  rate: number,
  count: CylinderCount = 4,
  cycles = CYCLES,
): Float32Array<ArrayBuffer> {
  const next = random(count + 40);
  const cycle = Math.round((rate * 120) / BASE_RPM);
  const out = samples(cycle * cycles);
  const events = count * 2;
  for (let e = 0; e < events * cycles; e++) {
    const start = Math.round(((e + (next() - 0.5) * 0.3) * cycle) / events);
    const level = 0.35 + next() * 0.65;
    const length = Math.round(rate * 0.006);
    for (let i = 0; i < length; i++) {
      const at = (start + i + out.length) % out.length;
      const env = Math.exp((-i / length) * 6) * (1 - i / length);
      out[at] = (out[at] ?? 0) + level * env * (next() * 2 - 1);
    }
  }
  return out;
}

/** Ar passando: ruído contínuo, com a emenda cruzada para não estalar. */
export function airNoise(rate: number, seconds = 3): Float32Array<ArrayBuffer> {
  const next = random(7);
  const length = Math.round(rate * seconds);
  const cross = Math.round(rate * 0.2);
  const raw = samples(length + cross).map(() => next() * 2 - 1);
  const out = raw.slice(0, length);
  for (let i = 0; i < cross; i++) {
    const t = (i / cross) * (Math.PI / 2);
    out[i] = (raw[i] ?? 0) * Math.sin(t) + (raw[length + i] ?? 0) * Math.cos(t);
  }
  return out;
}

/**
 * Resposta do escapamento: ecos do tubo, que voltam invertidos e mais abafados, e o abafador,
 * que espalha o som. Não muda com a rotação.
 */
export function pipeResponse(rate: number): Float32Array<ArrayBuffer> {
  const next = random(99);
  const out = samples(Math.round(rate * 0.16));
  const echo = (delay: number, back: number, level: number) => {
    let gain = level;
    for (let k = 0; k < 9; k++) {
      const at = k * delay * rate;
      const width = rate * (0.00012 + k * 0.00016);
      for (let i = Math.max(0, Math.floor(at - width * 4)); i < at + width * 4; i++) {
        const v = (gain * Math.exp(-(((i - at) / width) ** 2) / 2)) / (1 + k * 1.3);
        if (i < out.length) out[i] = (out[i] ?? 0) + v;
      }
      gain *= back;
    }
  };
  echo(0.0113, -0.58, 1);
  echo(0.0047, -0.46, 0.55);
  echo(0.0031, 0.35, 0.3);
  let soft = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    soft += (next() * 2 - 1 - soft) * 0.3;
    out[i] = (out[i] ?? 0) + soft * 0.16 * Math.exp(-t * 38) * Math.min(1, t * 300);
  }
  let energy = 0;
  for (const v of out) energy += v * v;
  return out.map((v) => v / Math.sqrt(energy));
}

interface Voice {
  update: (rpm: number, throttle: number | null, at: number, glide: number) => void;
  retune: (misfire: readonly number[], count: CylinderCount) => void;
  out: GainNode;
}

const loop = (ctx: BaseAudioContext, data: Float32Array<ArrayBuffer>) => {
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buffer.copyToChannel(data, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
};

/** Monta o motor em qualquer contexto de áudio; o mesmo caminho serve para gravar em teste. */
export function buildVoice(ctx: BaseAudioContext): Voice {
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7, db = 0) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.gain.value = db;
    return f;
  };
  const chain = (...nodes: AudioNode[]) => {
    nodes.reduce((a, b) => a.connect(b));
  };
  const out = ctx.createGain();
  out.gain.value = 0;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -16;
  limit.ratio.value = 5;
  chain(out, limit, ctx.destination);

  // Escapamento: pulsos → tubo → corpo do carro.
  const pulses = ctx.createGain();
  const drive = ctx.createWaveShaper();
  drive.curve = samples(1025).map((_, i) => Math.tanh(((i - 512) / 512) * 2.2));
  const pipe = ctx.createConvolver();
  pipe.normalize = false;
  const response = pipeResponse(ctx.sampleRate);
  const ir = ctx.createBuffer(1, response.length, ctx.sampleRate);
  ir.copyToChannel(response, 0);
  pipe.buffer = ir;
  const open = filter('lowpass', 2400, 0.5);
  const mouth = filter('highpass', 190, 0.6);
  const exhaust = ctx.createGain();
  chain(
    pulses,
    drive,
    pipe,
    // A boca do escape irradia pouco grave, e o alto-falante do celular menos ainda.
    mouth,
    filter('highpass', 110, 0.6),
    filter('peaking', 330, 0.8, 4),
    filter('highshelf', 700, 0.7, 9),
    open,
    exhaust,
    out,
  );

  const ticks = ctx.createGain();
  const tickSource = ctx.createGain();
  chain(tickSource, filter('bandpass', 3100, 0.8), ticks, out);

  const air = ctx.createGain();
  const airBand = filter('bandpass', 500, 0.6);
  const airSource = loop(ctx, airNoise(ctx.sampleRate));
  chain(airSource, airBand, air, out);
  airSource.start();

  let engine: AudioBufferSourceNode | null = null;
  let valves: AudioBufferSourceNode | null = null;
  let rate = 1;
  return {
    out,
    retune(misfire, count) {
      engine?.stop();
      valves?.stop();
      engine = loop(ctx, exhaustPulses(ctx.sampleRate, misfire, count));
      valves = loop(ctx, valveTicks(ctx.sampleRate, count));
      engine.connect(pulses);
      valves.connect(tickSource);
      for (const s of [engine, valves]) {
        s.playbackRate.value = rate;
        s.start();
      }
    },
    update(rpm, throttle, at, glide) {
      rate = rpm / BASE_RPM;
      const speed = Math.min(1, Math.max(0, (rpm - 700) / 4300));
      // Sem a borboleta, a rotação serve de medida do esforço.
      const load = Math.min(1, Math.max(speed * 0.8, ((throttle ?? 0) - 12) / 45));
      const to = (param: AudioParam, value: number) => param.setTargetAtTime(value, at, glide);
      if (engine) to(engine.playbackRate, rate);
      if (valves) to(valves.playbackRate, rate);
      to(pulses.gain, 0.5 + load * 0.3);
      to(open.frequency, 2000 + load * 4000);
      to(mouth.frequency, 190 + load * 260);
      to(exhaust.gain, 1 - load * 0.4);
      to(ticks.gain, 0.09 - speed * 0.04);
      to(airBand.frequency, 420 + speed * 1100);
      to(air.gain, 0.018 + load * 0.11);
    },
  };
}

/** Liga, desliga e acompanha a rotação lida (ou simulada) na tela. */
export class EngineSound {
  private ctx: AudioContext | null = null;
  private voice: Voice | null = null;
  private key = '';

  set(
    on: boolean,
    rpm: number | null,
    throttle: number | null,
    misfire: readonly number[],
    count: CylinderCount,
  ): void {
    if (!on || rpm === null || rpm <= 0) {
      if (this.ctx) this.voice?.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    this.ctx ??= new AudioContext();
    this.voice ??= buildVoice(this.ctx);
    const { ctx, voice } = this;
    void ctx.resume();
    const key = `${count}:${misfire.join()}`;
    if (key !== this.key) {
      voice.retune(misfire, count);
      this.key = key;
    }
    // As leituras chegam em degraus; o motor de verdade desliza entre elas.
    voice.update(rpm, throttle, ctx.currentTime, 0.16);
    voice.out.gain.setTargetAtTime(OUT, ctx.currentTime, 0.15);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
    this.voice = null;
    this.key = '';
  }
}
