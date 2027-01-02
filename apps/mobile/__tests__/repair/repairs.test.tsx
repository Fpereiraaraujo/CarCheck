import type { DiagnosticResult } from '@carcheck/obd-core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ConfirmProvider } from '@/design-system/confirm';
import { ThemeProvider } from '@/design-system/theme';
import { repairDocument } from '@/features/repair/repairDocument';
import { RepairScreen } from '@/features/repair/RepairScreen';
import type { HistoryEntry } from '@/history/HistoryStore';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import {
  forgetCarRepairs,
  getRepairs,
  parseRepairs,
  repairFor,
  repairProof,
  startRepair,
  updateRepair,
  type Repair,
} from '@/repair/repairs';

let mockEntries: HistoryEntry[] = [];
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'antes' }),
}));
jest.mock('@/history/HistoryProvider', () => ({ useHistory: () => ({ entries: mockEntries }) }));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));

const check = (id: string, at: number, codes: Record<string, string[]>, over: object = {}) =>
  ({
    id,
    origin: 'REAL',
    startedAt: at,
    finishedAt: at,
    context: { vehicleId: 'car', purchaseRequestAt: null },
    dtcs: Object.entries(codes).map(([code, states]) => ({ code, states, system: 'P', ecu: null })),
    queries: ['STORED_DTCS', 'PENDING_DTCS'].map((request) => ({ request, status: 'ANSWERED' })),
    mil: { status: 'OK', value: { on: false, dtcCount: 0 } },
    readiness: { status: 'OK', value: { ignition: 'SPARK', monitors: [{ complete: true }] } },
    ...over,
  }) as unknown as DiagnosticResult;
const entry = (result: DiagnosticResult): HistoryEntry => ({ id: result.id, savedAt: 1, result });
const before = check('antes', 100, { P0301: ['STORED'] });
const repair = (): Repair => getRepairs()[0]!;
const statusWith = (...after: DiagnosticResult[]) =>
  repairProof(repair(), [before, ...after].map(entry)).status;

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  mockEntries = [entry(before)];
  startRepair(before, 'car', null);
});

describe('prova do conserto', () => {
  it('não repete a mesma verificação e só compara depois do conserto', () => {
    startRepair(before, 'car', null);
    expect(getRepairs()).toHaveLength(1);
    const clean = check('d', 150, {});
    expect(statusWith(clean)).toBe('OPEN');
    updateRepair('antes', { doneAt: 200 });
    // Feita antes de marcar o conserto: não prova nada.
    expect(statusWith(clean)).toBe('WAITING');
  });

  it('o código de volta, ou autoteste faltando, nunca vira "não voltou"', () => {
    updateRepair('antes', { doneAt: 200 });
    const at = (codes: Record<string, string[]>, over = {}) => check('d', 300, codes, over);
    const monitors = (list: boolean[]) => ({
      readiness: { status: 'OK', value: { monitors: list.map((complete) => ({ complete })) } },
    });
    expect(statusWith(at({ P0301: ['PENDING'] }))).toBe('RETURNED');
    expect(statusWith(at({ P0301: ['PERMANENT'] }))).toBe('TESTING');
    expect(statusWith(at({}, monitors([true, false])))).toBe('TESTING');
    expect(statusWith(at({}, monitors([])))).toBe('TESTING');
    expect(statusWith(at({}, { readiness: undefined }))).toBe('TESTING');
    expect(statusWith(at({}, { mil: { status: 'NO_DATA' } }))).toBe('TESTING');
    expect(statusWith(at({}))).toBe('PASSED');
  });

  it('ignora verificação incompleta, simulada, de outro carro ou de compra', () => {
    updateRepair('antes', { doneAt: 200 });
    expect(statusWith(check('a', 300, {}, { queries: [] }))).toBe('WAITING');
    expect(statusWith(check('a', 300, {}, { origin: 'SIMULATED' }))).toBe('WAITING');
    expect(statusWith(check('a', 300, {}, { context: { vehicleId: 'outro' } }))).toBe('WAITING');
    const purchase = { context: { vehicleId: 'car', purchaseRequestAt: 1 } };
    expect(statusWith(check('a', 300, {}, purchase))).toBe('WAITING');
    expect(repairFor(getRepairs(), check('a', 300, {}, purchase))).toBeNull();
    expect(repairFor(getRepairs(), check('a', 300, {}))?.id).toBe('antes');
  });

  it('mostra código novo e vale a verificação mais recente', () => {
    updateRepair('antes', { doneAt: 200 });
    const proof = repairProof(repair(), [
      entry(check('a', 300, { P0301: ['STORED'] })),
      entry(check('b', 400, { P0420: ['PENDING'] })),
    ]);
    expect(proof.after?.id).toBe('b');
    expect(proof.newCodes).toEqual(['P0420']);
  });

  it('sai com o carro e lê sem confiar', () => {
    forgetCarRepairs('car');
    expect(getRepairs()).toEqual([]);
    expect(parseRepairs('[{"id":"x","beforeAt":1,"origin":"REAL","codes":["<b>"]},3]')).toEqual([]);
    expect(parseRepairs('lixo')).toEqual([]);
  });
});

describe('documento e tela', () => {
  it('PDF escapa o que a pessoa escreveu e não promete conserto', () => {
    updateRepair('antes', { doneAt: 200, service: 'Bobina <script>' });
    const proof = repairProof(repair(), [entry(check('d', 300, {}))]);
    const { html, text } = repairDocument(repair(), proof, 'Kia Cerato', 500);
    expect(html).toContain('Bobina &lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(text).toContain(copy.repair.disclaimer);
    expect(text).not.toMatch(/resolvid|100%|garantido/i);
    const demo = repairDocument({ ...repair(), origin: 'SIMULATED' }, proof, null, 500);
    expect(demo.text).toContain(copy.share.simulated);
  });

  it('marca o conserto e pede a verificação', async () => {
    await render(
      <ThemeProvider>
        <ConfirmProvider>
          <RepairScreen />
        </ConfirmProvider>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('repair-OPEN')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('repair-done'));
    expect(screen.getByTestId('repair-WAITING')).toBeTruthy();
    expect(repair().doneAt).not.toBeNull();
    expect(screen.getByTestId('repair-check')).toBeTruthy();
  });
});
