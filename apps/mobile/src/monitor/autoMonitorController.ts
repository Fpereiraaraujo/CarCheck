import type { ObdService } from '@/obd/ObdService';

import type { MonitorState, StartOutcome } from './monitor';

export interface AutoMonitorDeps {
  enabled: () => boolean;
  /** App na tela: o Android só deixa começar o serviço assim. */
  visible: () => boolean;
  monitor: () => MonitorState;
  start: (service: ObdService) => Promise<StartOutcome>;
}

/**
 * "Continuar lendo ao dirigir" (ADR 0028): liga o monitoramento quando o scanner real fica pronto
 * com o app na tela. Uma vez por conexão. Se a pessoa parar, só volta na próxima conexão; se
 * parou sozinho (motor desligado), volta quando ela reabre o app ou uma viagem começa.
 */
export class AutoMonitorController {
  private tried = false;
  private stoppedByUser = false;
  private wasRunning = false;

  constructor(
    private readonly service: ObdService,
    private readonly deps: AutoMonitorDeps,
  ) {}

  /** Algo mudou na conexão, no monitoramento ou nas preferências. */
  check(): void {
    const s = this.service.getState();
    const monitor = this.deps.monitor();
    if (monitor.status === 'RUNNING') {
      this.tried = true;
      this.wasRunning = true;
      return;
    }
    const ended = this.wasRunning;
    this.wasRunning = false;
    if (ended && (monitor.lastEnd === 'USER' || monitor.lastEnd === 'NOTIFICATION'))
      this.stoppedByUser = true;
    if (s.connection.step !== 'READY') {
      this.tried = false;
      this.stoppedByUser = false;
      return;
    }
    if (
      this.tried ||
      this.stoppedByUser ||
      s.origin !== 'REAL' ||
      s.purchaseInspection ||
      !this.deps.enabled() ||
      !this.deps.visible()
    )
      return;
    this.tried = true;
    void this.deps.start(this.service).catch(() => undefined);
  }

  /** O app voltou para a tela ou uma viagem começou: vale tentar de novo nesta conexão. */
  again(): void {
    this.check();
    if (this.deps.monitor().status === 'RUNNING') return;
    this.tried = false;
    this.check();
  }
}
