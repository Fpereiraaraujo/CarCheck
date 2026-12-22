import { FIRING_ORDER } from '../src/cycle';

const BASE_RPM = 800;

/**
 * Som ilustrativo do motor: uma volta completa do ciclo (quatro queimas) em repetição, mais rápida
 * conforme a rotação. Um cilindro sem queima deixa um buraco no ritmo, que é o que se ouve de fora.
 */
export class EngineSound {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private key = '';

  set(on: boolean, rpm: number | null, misfire: readonly number[]): void {
    const audible = on && rpm !== null && rpm > 0;
    if (!audible) {
      if (this.ctx && this.gain) this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      const low = this.ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 1100;
      this.gain.connect(low).connect(this.ctx.destination);
    }
    const { ctx, gain } = this;
    if (!gain) return;
    void ctx.resume();
    const key = misfire.join();
    if (!this.source || key !== this.key) {
      this.source?.stop();
      this.source = ctx.createBufferSource();
      this.source.buffer = engineLoop(ctx, misfire);
      this.source.loop = true;
      this.source.connect(gain);
      this.source.start();
      this.key = key;
    }
    this.source.playbackRate.setTargetAtTime(rpm / BASE_RPM, ctx.currentTime, 0.06);
    gain.gain.setTargetAtTime(0.5, ctx.currentTime, 0.12);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }
}

function engineLoop(ctx: AudioContext, misfire: readonly number[]): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.round(rate * (120 / BASE_RPM));
  const buffer = ctx.createBuffer(1, length, rate);
  buffer.copyToChannel(engineSamples(length, rate, misfire), 0);
  return buffer;
}

/** Amostras de um ciclo; a cauda de cada queima dá a volta para a emenda não estalar. */
export function engineSamples(length: number, rate: number, misfire: readonly number[]) {
  const out = new Float32Array(new ArrayBuffer(length * 4));
  FIRING_ORDER.forEach((cylinder, turn) => {
    const level = (misfire.includes(cylinder) ? 0.07 : 1) * (1 - turn * 0.05);
    const start = Math.round((turn * length) / 4);
    let noise = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      // A cauda chega a zero antes de completar o ciclo.
      const env = Math.min(1, t * 900) * Math.exp(-t * 34) * (1 - i / length);
      noise = noise * 0.82 + ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.18;
      const at = (start + i) % length;
      const body = Math.sin(2 * Math.PI * 62 * t) + 0.5 * Math.sin(2 * Math.PI * 118 * t + 0.6);
      out[at] = (out[at] ?? 0) + level * env * (body * 0.5 + noise * 0.7);
    }
  });
  return out;
}
