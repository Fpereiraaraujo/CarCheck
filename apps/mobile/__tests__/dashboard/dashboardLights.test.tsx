import { CancelToken, ObdSession } from '@carcheck/obd-core';
import { findScenario, MockTransport, VirtualClock } from '@carcheck/obd-sim';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import {
  getLights,
  markNoLights,
  MAX_ANSWERS,
  parseAnswers,
  toggleLight,
} from '@/dashboard/dashboardLights';
import { looksLikeScanner, splitDevices } from '@/features/connection/ConnectionScreen';
import { buildPurchaseReport } from '@/features/purchase/purchaseReport';
import { ResultBody } from '@/features/result/ResultScreen';
import { buildShareText } from '@/features/result/shareText';
import { systemRows } from '@/features/result/summaryMetrics';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

async function resultOf(id: string) {
  const clock = new VirtualClock();
  const session = new ObdSession(new MockTransport(findScenario(id), clock), clock);
  await clock.drive(session.scan());
  await clock.drive(session.connect('sim-obdii', new CancelToken()));
  const out = await clock.drive(session.runDiagnostic(new CancelToken(), () => undefined));
  if (!out) throw new Error('sem resultado');
  return out.result;
}

const FORBIDDEN =
  /100% saudável|seguro para dirigir|tudo certo|pode dirigir|carro saudável|sem nenhum problema|apagar (os )?c[oó]digos|limpar (os )?c[oó]digos/i;

beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

describe('luzes do painel: armazenamento', () => {
  it('marca, desmarca e guarda por verificação', () => {
    toggleLight('r1', 'ABS', 10);
    toggleLight('r1', 'AIRBAG', 11);
    expect(getLights('r1')).toEqual({ lights: ['AIRBAG', 'ABS'], at: 11 });
    toggleLight('r1', 'ABS', 12);
    expect(getLights('r1')?.lights).toEqual(['AIRBAG']);
    expect(getLights('r2')).toBeNull();
    // Desmarcar a última volta a "não respondido" (não vira "nenhuma acesa").
    toggleLight('r1', 'AIRBAG', 13);
    expect(getLights('r1')).toBeNull();
  });

  it('"nenhuma acesa" é resposta, diferente de não respondido', () => {
    markNoLights('r1', 5);
    expect(getLights('r1')).toEqual({ lights: [], at: 5 });
    toggleLight('r1', 'OIL', 6);
    expect(getLights('r1')?.lights).toEqual(['OIL']);
  });

  it('dado estranho salvo é descartado, nunca vira luz', () => {
    expect(parseAnswers('{"r1":{"lights":["AIRBAG","FOO"],"at":1},"r2":{"at":"x"}}')).toEqual({
      r1: { lights: ['AIRBAG'], at: 1 },
    });
    expect(parseAnswers('não é json')).toEqual({});
    expect(parseAnswers('[1,2]')).toEqual({});
  });

  it('guarda no máximo as respostas mais recentes', () => {
    for (let i = 0; i < MAX_ANSWERS + 5; i++) toggleLight(`r${i}`, 'ABS', i);
    expect(getLights('r0')).toBeNull();
    expect(getLights(`r${MAX_ANSWERS + 4}`)).not.toBeNull();
  });
});

describe('luzes do painel: textos', () => {
  it('cada luz tem nome e aviso, sem promessas proibidas', () => {
    for (const alert of Object.values(copy.dashboard.alerts)) {
      expect(alert.title.length).toBeGreaterThan(0);
      expect(`${alert.title} ${alert.body}`).not.toMatch(FORBIDDEN);
    }
    expect(copy.dashboard.intro).not.toMatch(FORBIDDEN);
  });
});

describe('luzes do painel no resultado', () => {
  it('airbag marcado: aviso grave no topo, sistema marcado e texto compartilhado', async () => {
    const result = await resultOf('sem-falhas');
    await render(<ResultBody result={result} onOpenFault={() => undefined} />);
    expect(screen.queryByTestId('dashboard-alerts')).toBeNull();
    await fireEvent.press(screen.getByTestId('light-AIRBAG'));
    expect(screen.getByTestId('dashboard-alerts')).toBeTruthy();
    expect(screen.getByTestId('alert-AIRBAG')).toBeTruthy();
    expect(screen.getByText(copy.dashboard.alerts.AIRBAG.title)).toBeTruthy();
    expect(screen.getByTestId('result-panel-note')).toBeTruthy();
    // Próximos passos começam pelas luzes; a gravidade registrada continua a do scanner.
    expect(screen.getByText(copy.dashboard.nextStepFirst)).toBeTruthy();
    expect(screen.getByText(copy.severity.NO_CODES_DETECTED.title)).toBeTruthy();
    expect(screen.getByTestId('light-AIRBAG').props.accessibilityState).toMatchObject({
      checked: true,
    });

    // A cobertura (o que ficou de fora do scanner) fica em Provas.
    await fireEvent.press(screen.getByTestId('result-tab-TECH'));
    expect(
      screen.getByLabelText(`${copy.systems.AIRBAG}: ${copy.dashboard.systemLit}`, {
        exact: false,
      }),
    ).toBeTruthy();

    const lights = getLights(result.id);
    const text = buildShareText(result, lights);
    expect(text).toContain(`${copy.share.panel}: ${copy.dashboard.short.AIRBAG}`);
  });

  it('"nenhuma luz acesa" registra a resposta e não mostra aviso', async () => {
    const result = await resultOf('sem-falhas');
    await render(<ResultBody result={result} onOpenFault={() => undefined} />);
    await fireEvent.press(screen.getByTestId('dashboard-none'));
    expect(screen.getByText(copy.dashboard.noneAnswered)).toBeTruthy();
    expect(screen.queryByTestId('dashboard-alerts')).toBeNull();
    expect(buildShareText(result, getLights(result.id))).toContain(copy.share.panelNone);
  });

  it('injeção marcada com a central dizendo luz apagada: explica a diferença', async () => {
    const result = await resultOf('sem-falhas');
    toggleLight(result.id, 'ENGINE', 1);
    await render(<ResultBody result={result} onOpenFault={() => undefined} />);
    expect(screen.getByText(copy.dashboard.engineMismatch)).toBeTruthy();
  });

  it('status dos sistemas: ABS marcado sai de "não consultado"', async () => {
    const result = await resultOf('sem-falhas');
    const rows = systemRows(result, { lights: ['ABS'], at: 1 });
    expect(rows.find((r) => r.title === copy.systems.ABS)).toMatchObject({
      status: copy.dashboard.systemLit,
      tone: 'attention',
    });
    expect(rows.find((r) => r.title === copy.systems.AIRBAG)?.status).toBe(copy.summary.notQueried);
  });

  it('laudo de compra: luz vermelha vira ponto grave informado pelo comprador', async () => {
    const result = await resultOf('sem-falhas');
    const car = { make: 'Kia', model: 'Cerato', year: 2011, odometerKm: null };
    const report = buildPurchaseReport(result, car, {}, { lights: ['AIRBAG', 'TIRES'], at: 1 });
    const airbag = report.findings.find((f) => f.text.includes(copy.dashboard.alerts.AIRBAG.title));
    expect(airbag).toMatchObject({ tone: 'serious', source: 'BUYER' });
    const tires = report.findings.find((f) => f.text.includes(copy.dashboard.alerts.TIRES.title));
    expect(tires).toMatchObject({ tone: 'attention', source: 'BUYER' });
    expect(report.serious).toBeGreaterThanOrEqual(1);
  });
});

describe('lista do Bluetooth', () => {
  const list = [
    { id: 'a', name: 'Wireless Controller' },
    { id: 'b', name: 'HT-3000G3' },
    { id: 'c', name: 'OBDII' },
    { id: 'd', name: 'thinkplus' },
    { id: 'e', name: 'myChevrolet' },
    { id: 'f', name: 'Vgate iCar Pro' },
  ];

  it('reconhece nomes comuns de scanner e ignora fones e controles', () => {
    expect(
      ['OBDII', 'OBD2', 'V-LINK', 'ELM327', 'Vgate iCar Pro', 'OBDLink MX+'].every(
        looksLikeScanner,
      ),
    ).toBe(true);
    expect(
      ['Wireless Controller', 'HT-3000G3', 'X8', 'thinkplus', 'myChevrolet'].some(looksLikeScanner),
    ).toBe(false);
  });

  it('prováveis scanners primeiro; os outros ficam separados', () => {
    const { scanners, others } = splitDevices(list, null);
    expect(scanners.map((d) => d.id)).toEqual(['c', 'f']);
    expect(others.map((d) => d.id)).toEqual(['a', 'b', 'd', 'e']);
  });

  it('o último usado fica entre os scanners mesmo com nome diferente', () => {
    const { scanners } = splitDevices(list, 'b');
    expect(scanners.map((d) => d.id)).toEqual(['b', 'c', 'f']);
  });

  it('sem nenhum provável scanner, mostra todos juntos', () => {
    const { scanners, others } = splitDevices(list.slice(0, 2), null);
    expect(scanners).toHaveLength(2);
    expect(others).toEqual([]);
  });
});
