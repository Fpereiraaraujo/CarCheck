import type { Cancel, Clock } from '@carcheck/obd-core';

interface Task {
  at: number;
  seq: number;
  fn: () => void;
}

/**
 * Relógio virtual para testes: o tempo só anda quando o teste manda. Nada depende da
 * velocidade da máquina.
 */
export class VirtualClock implements Clock {
  private time = 0;
  private seq = 0;
  private tasks: Task[] = [];

  now(): number {
    return this.time;
  }

  schedule(ms: number, fn: () => void): Cancel {
    const task: Task = { at: this.time + Math.max(0, ms), seq: this.seq++, fn };
    this.tasks.push(task);
    return () => {
      this.tasks = this.tasks.filter((t) => t !== task);
    };
  }

  get pendingTasks(): number {
    return this.tasks.length;
  }

  /** Executa a próxima tarefa agendada, avançando o tempo até ela. */
  runNext(): boolean {
    if (this.tasks.length === 0) return false;
    this.tasks.sort((a, b) => a.at - b.at || a.seq - b.seq);
    const task = this.tasks.shift() as Task;
    this.time = Math.max(this.time, task.at);
    task.fn();
    return true;
  }

  /** Avança o tempo executando tudo que vencer até lá. */
  async advance(ms: number): Promise<void> {
    const target = this.time + ms;
    for (;;) {
      await flushMicrotasks();
      this.tasks.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = this.tasks[0];
      if (!next || next.at > target) break;
      this.runNext();
    }
    this.time = target;
    await flushMicrotasks();
  }

  /**
   * Conduz uma promessa até ela terminar, alternando microtarefas e tarefas agendadas.
   * Falha se nada mais puder acontecer (impasse), em vez de travar o teste.
   */
  async drive<T>(promise: Promise<T>, maxTasks = 100_000): Promise<T> {
    let settled = false;
    let value: T | undefined;
    let error: unknown;
    let failed = false;
    promise.then(
      (v) => {
        settled = true;
        value = v;
      },
      (e: unknown) => {
        settled = true;
        failed = true;
        error = e;
      },
    );
    for (let i = 0; i < maxTasks; i++) {
      await flushMicrotasks();
      if (settled) break;
      if (!this.runNext()) {
        await flushMicrotasks();
        if (settled) break;
        throw new Error(
          'VirtualClock: impasse (nenhuma tarefa agendada e a promessa não terminou)',
        );
      }
    }
    if (!settled) throw new Error('VirtualClock: limite de tarefas atingido');
    if (failed) throw error;
    return value as T;
  }
}

export async function flushMicrotasks(rounds = 30): Promise<void> {
  for (let i = 0; i < rounds; i++) await Promise.resolve();
}
