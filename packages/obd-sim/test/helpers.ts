import { CancelToken, CommandPolicy, ObdSession, type DiagnosticResult } from '@carcheck/obd-core';

import { MockTransport, VirtualClock, type MockTransportOptions, type SimScenario } from '../src';

export interface RunOutcome {
  connection: ReturnType<ObdSession['state']>;
  result: DiagnosticResult | null;
  finalState: ReturnType<ObdSession['state']>;
  transport: MockTransport;
  writesAfterCancel: number;
  clock: VirtualClock;
}

/** Conecta e roda a verificação de um cenário inteiro sobre o relógio virtual. */
export async function runScenario(
  scenario: SimScenario,
  options: MockTransportOptions = {},
): Promise<RunOutcome> {
  const clock = new VirtualClock();
  const transport = new MockTransport(scenario, clock, options);
  const session = new ObdSession(transport, clock);
  await clock.drive(session.scan());
  let connection = session.state();
  let result: DiagnosticResult | null = null;
  let writesAfterCancel = 0;
  if (connection.step === 'DEVICE_FOUND') {
    connection = await clock.drive(session.connect('sim-obdii', new CancelToken()));
  }
  if (connection.step === 'READY') {
    const token = new CancelToken();
    let writesAtCancel = -1;
    const outcome = await clock.drive(
      session.runDiagnostic(token, (p) => {
        if (
          scenario.expected.cancelAtQuery !== undefined &&
          p.done + 1 === scenario.expected.cancelAtQuery &&
          p.current
        ) {
          writesAtCancel = transport.writtenLines.length;
          token.cancel();
        }
      }),
    );
    result = outcome?.result ?? null;
    if (writesAtCancel >= 0) {
      await clock.advance(10_000);
      writesAfterCancel = transport.writtenLines.length - writesAtCancel;
    }
  }
  return { connection, result, finalState: session.state(), transport, writesAfterCancel, clock };
}

export function assertAllWritesAllowed(lines: readonly string[]): void {
  const forbidden = lines.filter((l) => !CommandPolicy.isAllowedLine(l));
  if (forbidden.length > 0) throw new Error(`Escritas fora da allowlist: ${forbidden.join(', ')}`);
}
