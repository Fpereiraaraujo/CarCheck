import { CancelToken, ObdSession, type DiagnosticResult } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';
import { render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ReadinessCard } from '@/features/result/ReadinessCard';
import { ResultBody } from '@/features/result/ResultScreen';
import { readinessView } from '@/features/result/readinessView';
import { buildShareText } from '@/features/result/shareText';
import { HISTORY_SCHEMA, parseStoredResult } from '@/history/HistoryStore';

async function resultOf(id: string): Promise<DiagnosticResult> {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

describe('autotestes da central (prontidão)', () => {
  it('tudo concluído: sem aviso de códigos apagados', async () => {
    const view = readinessView((await resultOf('sem-falhas')).readiness);
    expect(view).toMatchObject({ done: 8, total: 8, incomplete: 0, recentlyClearedHint: false });
  });

  it('vários incompletos: sugere códigos apagados, sem mudar a gravidade', async () => {
    const result = await resultOf('codigos-apagados');
    expect(readinessView(result.readiness)).toMatchObject({
      incomplete: 5,
      recentlyClearedHint: true,
    });
    expect(result.assessment.severity).toBe('NO_CODES_DETECTED');
  });

  it('leitura sem resposta não vira "concluído"', () => {
    expect(readinessView({ status: 'TIMEOUT', at: 1, origin: 'REAL' })).toBeNull();
    expect(readinessView(undefined)).toBeNull();
  });

  it('cartão mostra cada monitor e o aviso', async () => {
    const { readiness } = await resultOf('codigos-apagados');
    await render(<ReadinessCard readiness={readiness} />);
    expect(screen.getByText(copy.readiness.summary(3, 8))).toBeTruthy();
    expect(screen.getByTestId('readiness-ring')).toBeTruthy();
    expect(screen.getByTestId('readiness-recently-cleared')).toBeTruthy();
    expect(
      screen.getByLabelText(`${copy.readiness.monitors.CATALYST}: ${copy.readiness.incomplete}`),
    ).toBeTruthy();
    expect(screen.getByText(copy.readiness.incompleteNote)).toBeTruthy();
  });

  it('cartão some em verificação antiga e avisa quando a central não respondeu', async () => {
    const empty = await render(
      <ReadinessCard readiness={{ status: 'NOT_REQUESTED', at: null, origin: 'REAL' }} />,
    );
    expect(empty.queryByTestId('readiness')).toBeNull();
    await empty.unmount();
    await render(<ReadinessCard readiness={{ status: 'TIMEOUT', at: 1, origin: 'REAL' }} />);
    expect(screen.getByText(copy.readiness.unavailable)).toBeTruthy();
  });

  it('histórico antigo sem o campo vira "não consultado"', async () => {
    const result = await resultOf('sem-falhas');
    const { readiness: _omit, ...old } = result;
    const parsed = parseStoredResult(JSON.stringify(old), HISTORY_SCHEMA);
    expect(parsed?.readiness).toEqual({ status: 'NOT_REQUESTED', at: null, origin: 'SIMULATED' });
  });

  it('texto para compartilhar lista os não concluídos', async () => {
    const text = buildShareText(await resultOf('codigos-apagados'));
    expect(text).toContain(`${copy.share.readiness}: ${copy.readiness.summary(3, 8)}`);
    expect(text).toContain(copy.readiness.monitors.EGR_SYSTEM);
  });

  it('códigos apagados há pouco: aviso também no topo do resultado', async () => {
    const result = await resultOf('codigos-apagados');
    await render(<ResultBody result={result} onOpenFault={() => undefined} />);
    expect(screen.getByTestId('result-recently-cleared')).toBeTruthy();
    expect(screen.getByText(copy.readiness.recentlyClearedTop)).toBeTruthy();
  });

  it('autotestes completos: sem aviso no topo', async () => {
    await render(
      <ResultBody result={await resultOf('sem-falhas')} onOpenFault={() => undefined} />,
    );
    expect(screen.queryByTestId('result-recently-cleared')).toBeNull();
  });
});
