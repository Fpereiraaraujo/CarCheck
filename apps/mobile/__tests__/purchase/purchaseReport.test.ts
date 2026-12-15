import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';

import { copy } from '@/copy/pt-BR';
import {
  buildPurchaseHtml,
  buildPurchaseText,
  escapeHtml,
} from '@/features/purchase/purchaseDocument';
import { emptyDraft, parseDraft, parseOdometer } from '@/features/purchase/purchaseDraft';
import {
  buildPurchaseReport,
  formatKm,
  type InspectedCar,
} from '@/features/purchase/purchaseReport';

async function resultOf(id: string) {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

const CAR: InspectedCar = { make: 'Fiat', model: 'Argo', year: 2019, odometerKm: 58200 };
const FORBIDDEN = /100% saudável|seguro para dirigir|tudo certo|aprovado/i;
const p = copy.purchase;

describe('laudo de compra', () => {
  it('sem códigos e sem respostas ruins: nenhum ponto, mas nunca diz que o carro está bom', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, {
      BULB_CHECK: 'GOOD',
      COLD_START: 'GOOD',
    });
    expect(report.serious + report.attention).toBe(0);
    const text = buildPurchaseText(report, 0);
    expect(text).toContain(p.summary(0, 0));
    expect(text).toContain(p.disclaimer);
    expect(text).not.toMatch(FORBIDDEN);
  });

  it('código permanente e luz acesa são pontos importantes, no topo', async () => {
    const report = buildPurchaseReport(await resultOf('permanente'), CAR, {});
    expect(report.findings[0]?.tone).toBe('serious');
    const texts = report.findings.map((f) => f.text);
    expect(texts).toContain(p.findings.milOn);
    expect(texts.some((t) => t.startsWith('P0420') && t.includes('permanente'))).toBe(true);
    expect(report.findings.every((f) => f.source === 'SCANNER')).toBe(true);
  });

  it('autotestes incompletos: avisa que os códigos podem ter sido apagados há pouco', async () => {
    const result = await resultOf('codigos-apagados');
    const report = buildPurchaseReport(result, CAR, {});
    expect(
      report.findings.some(
        (f) => f.text === p.findings.recentlyCleared(report.readiness?.incomplete ?? -1),
      ),
    ).toBe(true);
  });

  it('luz que não acende no teste da chave com a central dizendo "apagada": suspeita de lâmpada retirada', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, { BULB_CHECK: 'BAD' });
    expect(report.findings[0]).toEqual({
      tone: 'serious',
      source: 'BUYER',
      text: p.checks.BULB_CHECK.findingMilOff,
    });
  });

  it('com a luz acesa, a lâmpada que não acende no teste usa o texto geral', async () => {
    const report = buildPurchaseReport(await resultOf('falha-combustao'), CAR, {
      BULB_CHECK: 'BAD',
    });
    expect(report.findings.map((f) => f.text)).toContain(p.checks.BULB_CHECK.finding);
  });

  it('leitura incompleta entra como ponto de atenção', async () => {
    const report = buildPurchaseReport(await resultOf('codigo-e-parcial'), CAR, {});
    expect(report.findings.some((f) => f.text.startsWith('Não foi possível ler:'))).toBe(true);
  });

  it('respostas do comprador são marcadas como do comprador, e "não conferido" aparece no laudo', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, { SMOKE: 'BAD' });
    expect(report.findings).toContainEqual({
      tone: 'attention',
      source: 'BUYER',
      text: p.checks.SMOKE.finding,
    });
    const text = buildPurchaseText(report, 0);
    expect(text).toContain(`${p.checks.NOISE.question} ${p.notChecked}`);
    expect(text).toContain(`${p.checks.SMOKE.question} ${p.checks.SMOKE.bad}`);
  });

  it('dado simulado é avisado no texto e no PDF', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, {});
    expect(report.origin).toBe('SIMULATED');
    expect(buildPurchaseText(report, 0).split('\n')[1]).toBe(p.simulated);
    expect(buildPurchaseHtml(report, 0)).toContain(escapeHtml(p.simulated));
  });

  it('PDF escapa o que o usuário digitou e não traz placa, chassi nem VIN', async () => {
    const report = buildPurchaseReport(
      await resultOf('sem-falhas'),
      { make: '<script>alert(1)</script>', model: 'A & B', year: null, odometerKm: null },
      {},
    );
    const html = buildPurchaseHtml(report, 0);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).not.toMatch(/\bVIN\b|placa|chassi/i);
    expect(html).not.toMatch(FORBIDDEN);
  });

  it('leitura ausente nunca vira zero no laudo', async () => {
    const report = buildPurchaseReport(await resultOf('sensores-indisponiveis'), CAR, {});
    for (const r of report.readings) expect(r.text).not.toMatch(/^0(,0)? /);
  });
});

describe('rascunho do laudo', () => {
  it('lê o rascunho sem confiar nele', () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft('{')).toBeNull();
    expect(parseDraft('{"make":"x"}')).toBeNull();
    const d = parseDraft(
      JSON.stringify({
        startedAt: 5,
        make: 'Kia',
        answers: { SMOKE: 'BAD', NOISE: 'talvez', X: 'GOOD' },
      }),
    );
    expect(d).toEqual({ ...emptyDraft(5), make: 'Kia', answers: { SMOKE: 'BAD' } });
  });

  it('quilometragem: só números, pontos aceitos', () => {
    expect(parseOdometer('')).toBeNull();
    expect(parseOdometer('58.200')).toBe(58200);
    expect(parseOdometer('58 mil')).toBe('INVALID');
    expect(parseOdometer('12345678')).toBe('INVALID');
    expect(formatKm(1234567)).toBe('1.234.567');
  });
});
