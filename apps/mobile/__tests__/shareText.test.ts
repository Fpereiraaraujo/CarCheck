import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';

import { copy } from '@/copy/pt-BR';
import { buildShareText } from '@/features/result/shareText';

async function resultOf(id: string) {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

describe('texto para compartilhar', () => {
  it('avisa que é simulado, lista o código com a explicação e o alcance da leitura', async () => {
    const text = buildShareText(await resultOf('falha-combustao'));
    expect(text.split('\n')[1]).toBe(copy.share.simulated);
    expect(text).toMatch(/- P0301 \(.+\): Falha de combustão no cilindro 1/);
    expect(text).toContain(copy.share.scope);
    expect(text).toContain(copy.share.footer);
  });

  it('leitura incompleta lista o que faltou', async () => {
    const text = buildShareText(await resultOf('codigo-e-parcial'));
    expect(text).toContain(`${copy.share.incomplete}:`);
    expect(text).toContain(`${copy.faultQueries.PENDING_DTCS}: ${copy.queryStatus.NO_DATA}`);
  });

  it('sem código e com consulta sem resposta não diz que está sem códigos', async () => {
    const full = await resultOf('sem-falhas');
    const text = buildShareText({
      ...full,
      assessment: { ...full.assessment, completeness: 'PARTIAL' },
    });
    expect(text).toContain(copy.share.codesUnread);
    expect(text).not.toContain(copy.share.noCodes);
  });

  it('nunca diz que o carro está saudável nem traz dados pessoais', async () => {
    const text = buildShareText(await resultOf('sem-falhas'));
    expect(text).not.toMatch(/100% saudável|seguro para dirigir|tudo certo/i);
    expect(text).not.toMatch(/VIN|placa|chassi/i);
    expect(text).toContain(copy.share.noCodes);
  });
});
