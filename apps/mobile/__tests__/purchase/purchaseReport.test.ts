import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';

import { copy } from '@/copy/pt-BR';
import {
  buildPurchaseHtml,
  buildPurchaseText,
  escapeHtml,
} from '@/features/purchase/purchaseDocument';
import {
  attachResult,
  canAttach,
  clearDraft,
  createPurchaseCandidate,
  emptyDraft,
  nextPurchaseRequestAt,
  parseDraft,
  parseOdometer,
  rememberPurchaseResult,
  selectPurchaseCandidate,
  updatePurchaseDraft,
  validPlate,
} from '@/features/purchase/purchaseDraft';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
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

  it('central contou mais km que o painel: ponto importante; dentro da folga ou sem km, nada', async () => {
    const result = await resultOf('sem-falhas'); // 12.400 km desde a limpeza
    const found = (odometerKm: number | null) =>
      buildPurchaseReport(result, { ...CAR, odometerKm }, {}).findings.find((f) =>
        f.text.startsWith('A central do motor contou'),
      );
    expect(found(9_000)).toEqual({
      tone: 'serious',
      source: 'SCANNER',
      text: p.findings.odometerMismatch('12.400 km', '9.000'),
    });
    expect(found(12_350)).toBeUndefined();
    expect(found(58_200)).toBeUndefined();
    expect(found(null)).toBeUndefined();
  });

  it('código permanente e luz acesa são pontos importantes, no topo', async () => {
    const report = buildPurchaseReport(await resultOf('permanente'), CAR, {});
    expect(report.findings[0]?.tone).toBe('serious');
    const texts = report.findings.map((f) => f.text);
    expect(texts).toContain(p.findings.milOn);
    expect(texts.some((t) => t.startsWith('P0420') && t.includes('permanente'))).toBe(true);
    expect(report.findings.every((f) => f.source === 'SCANNER')).toBe(true);
  });

  it('autotestes incompletos sem contadores: registra prontidão pendente sem concluir reinício', async () => {
    const full = await resultOf('codigos-apagados');
    const { DISTANCE_SINCE_CLEAR, TIME_SINCE_CLEAR, ...rest } = full.readings;
    void DISTANCE_SINCE_CLEAR;
    void TIME_SINCE_CLEAR;
    const report = buildPurchaseReport({ ...full, readings: rest }, CAR, {});
    expect(
      report.findings.some(
        (f) => f.text === p.findings.readinessPending(report.readiness?.incomplete ?? -1),
      ),
    ).toBe(true);
  });

  it('mapa dos sistemas: diz o que não foi consultado e o que conferir pessoalmente', async () => {
    const report = buildPurchaseReport(await resultOf('permanente'), CAR, {});
    const line = (name: string) => report.systems.find((s) => s.name === name);
    expect(report.systems).toHaveLength(8);
    expect(line(copy.xray.systems.exhaust.name)).toMatchObject({
      label: copy.xray.states.attention,
      check: copy.xray.checks.exhaust,
    });
    expect(line(copy.xray.systems.chassis.name)?.label).toBe(copy.xray.states.otherModule);
    for (const doc of [buildPurchaseText(report, 0), buildPurchaseHtml(report, 0)]) {
      expect(doc).toContain(p.systemsTitle);
      expect(doc).toContain(copy.xray.states.otherModule);
      expect(doc).not.toMatch(FORBIDDEN);
    }
    expect(buildPurchaseReport(null, CAR, {}).systems).toEqual([]);
  });

  it('combina prontidão pendente e contadores como observações distintas', async () => {
    const report = buildPurchaseReport(await resultOf('codigos-apagados'), CAR, {});
    const texts = report.findings.map((f) => f.text);
    expect(texts).toContain(p.findings.counterObserved('18 km e 34 min de motor ligado'));
    expect(texts).toContain(p.findings.readinessPending(report.readiness?.incomplete ?? -1));
    expect(report.attention).toBe(1);
  });

  it('tabela de leituras usa o mesmo formato do resumo para os contadores', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, {});
    expect(report.readings).toContainEqual(
      expect.objectContaining({
        label: copy.result.readings.TIME_SINCE_CLEAR,
        text: '350 h 0 min de motor ligado',
      }),
    );
    expect(report.readings).toContainEqual(
      expect.objectContaining({
        label: copy.result.readings.DISTANCE_SINCE_CLEAR,
        text: '12.400 km',
      }),
    );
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
    const unavailable = report.readings.filter((row) => row.status !== 'OK');
    expect(unavailable.length).toBeGreaterThan(0);
    for (const row of unavailable) expect(row.text).not.toMatch(/^0(,0)? /);
    // Velocidade zero foi de fato medida com sucesso e deve continuar sendo apresentada.
    expect(report.readings).toContainEqual(
      expect.objectContaining({
        label: copy.result.readings.VEHICLE_SPEED,
        status: 'OK',
        text: '0 km/h',
      }),
    );
  });
});

describe('laudo de compra: leituras da ADR 0009', () => {
  it('18 km e tempo são apresentados com origem, sem limiar universal', async () => {
    const report = buildPurchaseReport(await resultOf('codigos-apagados'), CAR, {});
    expect(report.findings).toContainEqual({
      tone: 'info',
      source: 'SCANNER',
      text: p.findings.counterObserved('18 km e 34 min de motor ligado'),
    });
  });

  it('zerada há muito tempo: só informação, não conta como ponto de atenção', async () => {
    const report = buildPurchaseReport(await resultOf('sem-falhas'), CAR, {});
    expect(report.findings).toEqual([
      {
        tone: 'info',
        source: 'SCANNER',
        text: p.findings.counterObserved('12.400 km e 350 h 0 min de motor ligado'),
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
    expect(report.findings.some((f) => f.text.includes('Contadores desde a limpeza'))).toBe(false);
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

it('relatório sem scanner preserva observações declaradas e marca eletrônica não realizada', () => {
  const report = buildPurchaseReport(
    null,
    { ...CAR, askingPriceMinor: 3800000 },
    { TIRES: 'BAD', NOISE: 'NA' },
  );
  expect(report.electronic).toBe('NOT_PERFORMED');
  expect(report.origin).toBe('DECLARED');
  const text = buildPurchaseText(report, 0);
  expect(text).toContain(p.noReadCodes);
  expect(text).toContain(p.historyNotRequested);
  expect(text).toContain(p.notApplicable);
  expect(text).toContain('R$ 38.000,00');
  expect(text).not.toContain(p.simulated);
});

describe('rascunho do laudo', () => {
  it('migra rascunho legado, mantém candidatos separados e guarda o resultado parcial fora do histórico', async () => {
    const storage = new MemoryPreferences({
      'purchase.draft': JSON.stringify({ startedAt: 5, make: 'Legado' }),
    });
    setPreferencesForTests(storage);
    const candidate = createPurchaseCandidate(5)!;
    expect(candidate.id).not.toBe('purchase-5');
    const requestAt = nextPurchaseRequestAt(6);
    updatePurchaseDraft(candidate.id, {
      checkRequestedAt: requestAt,
      lastRequestAt: requestAt,
      plate: 'ABC1D23',
    });
    const result = await resultOf('codigo-e-parcial');
    const purchase = {
      ...result,
      context: { vehicleId: null, purchaseRequestAt: requestAt, purchaseCandidateId: candidate.id },
    };
    rememberPurchaseResult(purchase);
    const data = () =>
      JSON.parse(storage.get('purchase.workspace') ?? '{}') as {
        candidates: (typeof candidate)[];
        activeId: string;
      };
    const saved = data().candidates.find((item) => item.id === candidate.id)!;
    expect(saved.pendingSnapshot?.id).toBe(result.id);
    expect(
      canAttach(saved, {
        ...purchase,
        context: { ...purchase.context, purchaseCandidateId: 'purchase-5' },
      }),
    ).toBe(false);
    attachResult(saved, result.id, purchase);
    expect(data().candidates.find((item) => item.id === candidate.id)?.resultSnapshot?.id).toBe(
      result.id,
    );
    selectPurchaseCandidate(candidate.id);
    clearDraft();
    expect(data().candidates.map((item) => item.id)).toEqual(['purchase-5']);
    expect(validPlate('ABC-1234')).toBe(true);
    expect(validPlate('ABC1D23')).toBe(true);
    expect(validPlate('ABC123')).toBe(false);
  });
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
