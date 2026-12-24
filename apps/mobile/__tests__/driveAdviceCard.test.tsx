import { CancelToken, ObdSession, type DiagnosticResult } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';
import { act, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { formatDateTime } from '@/design-system/format';
import { recordClear } from '@/dtcClear/clearLog';
import { ADVICE_VALID_MS } from '@/features/result/driveAdvice';
import { DriveAdviceCard } from '@/features/result/ResultCards';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const NOW = Date.UTC(2026, 11, 24, 18);

async function check(id: string, finishedAt: number): Promise<DiagnosticResult> {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return { ...out.result, startedAt: finishedAt - 5000, finishedAt };
}
const hot = (r: DiagnosticResult): DiagnosticResult => ({
  ...r,
  readings: {
    ...r.readings,
    COOLANT_TEMP: {
      status: 'OK',
      value: 118,
      unit: 'celsius',
      kind: 'MEASURED',
      at: 1,
      origin: 'SIMULATED',
      ecu: null,
      raw: '',
    },
  },
});

describe('"Posso rodar?" só responde pelo agora', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    setPreferencesForTests(new MemoryPreferences());
  });
  afterEach(() => jest.useRealTimers());

  it('verificação recente responde; com 1 hora de tela aberta passa a pedir outra', async () => {
    await render(<DriveAdviceCard result={await check('sem-falhas', NOW)} />);
    expect(screen.getByTestId('drive-advice-CLEAR')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(ADVICE_VALID_MS + 10);
    });
    expect(screen.queryByTestId('drive-advice-CLEAR')).toBeNull();
    expect(screen.getByTestId('drive-advice-AGAIN')).toHaveTextContent(
      new RegExp(copy.result.drive.again),
    );
  });

  it('no histórico nunca responde no presente, nem recém-feita, e diz a data', async () => {
    const result = hot(await check('sem-falhas', NOW));
    await render(<DriveAdviceCard result={result} past />);
    expect(screen.getByTestId('drive-advice-AGAIN')).toBeTruthy();
    expect(screen.getByText(copy.result.drive.old(formatDateTime(NOW)))).toBeTruthy();
  });

  it('códigos apagados depois da verificação: pede para verificar de novo', async () => {
    await render(<DriveAdviceCard result={await check('falha-combustao', NOW)} />);
    expect(screen.getByTestId('drive-advice-CAUTION')).toBeTruthy();
    await act(async () => {
      recordClear({ at: NOW + 60_000, codes: ['P0301'], origin: 'SIMULATED', carId: null });
    });
    expect(screen.getByText(copy.result.drive.cleared(formatDateTime(NOW + 60_000)))).toBeTruthy();
  });

  it('apagar no modo demonstração não mexe na resposta de um carro real', async () => {
    const result = { ...(await check('sem-falhas', NOW)), origin: 'REAL' as const };
    recordClear({ at: NOW + 60_000, codes: [], origin: 'SIMULATED', carId: null });
    await render(<DriveAdviceCard result={result} />);
    expect(screen.getByTestId('drive-advice-CLEAR')).toBeTruthy();
  });

  it('"não rode" da última verificação continua valendo depois de 1 hora', async () => {
    await render(
      <DriveAdviceCard result={hot(await check('sem-falhas', NOW - 2 * ADVICE_VALID_MS))} />,
    );
    expect(screen.getByTestId('drive-advice-STOP')).toBeTruthy();
  });
});
