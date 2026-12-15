import type {
  Cancel,
  Clock,
  DeviceCandidate,
  Transport,
  TransportState,
  Unsubscribe,
} from '../src';

/** Relógio manual mínimo para os testes do núcleo (o simulador tem um completo). */
export class TestClock implements Clock {
  time = 0;
  private tasks: { at: number; fn: () => void; id: number }[] = [];
  private id = 0;
  now() {
    return this.time;
  }
  schedule(ms: number, fn: () => void): Cancel {
    const task = { at: this.time + ms, fn, id: this.id++ };
    this.tasks.push(task);
    return () => {
      this.tasks = this.tasks.filter((t) => t !== task);
    };
  }
  async advance(ms: number) {
    const target = this.time + ms;
    for (;;) {
      await flush();
      this.tasks.sort((a, b) => a.at - b.at || a.id - b.id);
      const next = this.tasks[0];
      if (!next || next.at > target) break;
      this.tasks.shift();
      this.time = next.at;
      next.fn();
    }
    this.time = target;
    await flush();
  }
}

export async function flush() {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

/** Transporte roteirizado: responde cada linha com o texto da tabela (ou nada). */
export class ScriptedTransport implements Transport {
  readonly origin = 'SIMULATED' as const;
  readonly written: string[] = [];
  private data = new Set<(c: Uint8Array) => void>();
  private states = new Set<(s: TransportState) => void>();
  private buffer = '';
  constructor(
    private readonly clock: TestClock,
    private readonly script: (line: string) => string | null,
    private readonly delayMs = 10,
  ) {}
  scan(): Promise<DeviceCandidate[]> {
    return Promise.resolve([{ id: 'd', name: 'd' }]);
  }
  connect(): Promise<void> {
    return Promise.resolve();
  }
  write(bytes: Uint8Array): Promise<void> {
    for (const b of bytes) this.buffer += String.fromCharCode(b);
    let i = this.buffer.indexOf('\r');
    while (i !== -1) {
      const line = this.buffer.slice(0, i);
      this.buffer = this.buffer.slice(i + 1);
      this.written.push(line);
      const reply = this.script(line);
      if (reply !== null) this.clock.schedule(this.delayMs, () => this.emit(reply));
      i = this.buffer.indexOf('\r');
    }
    return Promise.resolve();
  }
  emit(text: string) {
    const chunk = Uint8Array.from(text, (c) => c.charCodeAt(0));
    for (const l of this.data) l(chunk);
  }
  drop() {
    for (const l of this.states) l('DISCONNECTED');
  }
  onData(l: (c: Uint8Array) => void): Unsubscribe {
    this.data.add(l);
    return () => this.data.delete(l);
  }
  onStateChange(l: (s: TransportState) => void): Unsubscribe {
    this.states.add(l);
    return () => this.states.delete(l);
  }
  disconnect(): Promise<void> {
    this.drop();
    return Promise.resolve();
  }
}
