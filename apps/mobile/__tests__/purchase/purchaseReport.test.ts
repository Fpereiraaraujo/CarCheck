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

  it('autotestes incompletos sem os contadores: avisa que a memória pode ter sido zerada há pouco', async () => {
    const full = await resultOf('codigos-apagados');
    const { DISTANCE_SINCE_CLEAR, TIME_SINCE_CLEAR, ...rest } = full.readings;
    void DISTANCE_SINCE_CLEAR;
    void TIME_SINCE_CLEAR;
    const report = buildPurchaseReport({ ...full, readings: rest }, CAR, {});
    expect(
      report.findings.some(
        (f) => f.text === p.findings.recentlyCleared(report.readiness?.incomplete ?? -1),
      ),
    ).toBe(true);
  });

  it('com os contadores dizendo o mesmo, o aviso dos autotestes não se repete', async () => {
    const report = buildPurchaseReport(await resultOf('codigos-apagados'), CAR, {});
    const texts = report.findings.map((f) => f.text);
    expect(texts.filter((t) => t.includes('zerada') || t.includes('autotestes'))).toHaveLength(1);
    expect(report.attention).toBe(1);
  });

  it('tabela de leituras usa o mesmo formato do resumo para os contadores', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, {});
    expect(report.readings).toContainEqual({
      label: copy.result.readings.TIME_SINCE_CLEAR,
      text: '350 h 0 min de motor ligado',
    });
    expect(report.readings).toContainEqual({
      label: copy.result.readings.DISTANCE_SINCE_CLEAR,
      text: '12.400 km',
    });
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

describe('laudo de compra: leituras da ADR 0009', () => {
  it('memória de falhas zerada há 18 km: ponto de atenção com km e tempo', async () => {
    const report = buildPurchaseReport(await resultOf('codigos-apagados'), CAR, {});
    expect(report.findings).toContainEqual({
      tone: 'attention',
      source: 'SCANNER',
      text: p.findings.recentlyClearedCounters('18 km e 34 min de motor ligado'),
    });
  });

  it('zerada há muito tempo: só informação, não conta como ponto de atenção', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, {});
    expect(report.findings).toEqual([
      {
        tone: 'info',
        source: 'SCANNER',
        text: p.findings.clearedLongAgo('12.400 km e 350 h 0 min de motor ligado'),
      },
    ]);
    expect(report.serious + report.attention).toBe(0);
  });

  it('rodou com a luz acesa: ponto de atenção com a distância', async () => {
    const report = buildPurchaseReport(await resultOf('falha-combustao'), CAR, {});
    expect(report.findings.map((f) => f.text)).toContain(p.findings.distanceWithMil('230 km'));
  });

  it('carro que não informa os contadores: nenhum achado inventado', async () => {
    const report = buildPurchaseReport(await resultOf('sem-velocidade'), CAR, {});
    expect(report.findings.some((f) => f.text.includes('memória de falhas foi zerada'))).toBe(
      false,
    );
  });

  it('contador no máximo (65.535) aparece como "ou mais"', async () => {
    const result = await resultOf('sem-falhas');
    const ok = result.readings.DISTANCE_SINCE_CLEAR;
    if (ok?.status !== 'OK') throw new Error('esperava leitura OK');
    const saturated = {
      ...result,
      readings: { ...result.readings, DISTANCE_SINCE_CLEAR: { ...ok, value: 65535 } },
    };
    const report = buildPurchaseReport(saturated, CAR, {});
    expect(report.findings[0]?.text).toContain('65.535 km ou mais');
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
