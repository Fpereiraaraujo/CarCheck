import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { onMaintenance } from '@/alerts/runtime';
import { DEFAULT_SETTINGS } from '@/alerts/settings';
import { EMPTY_STATE } from '@/alerts/types';
import {
  documentStatus,
  forgetCarDocuments,
  getDocuments,
  nextYear,
  parseDocuments,
  setDocumentDue,
} from '@/documents/documents';
import { formatDate } from '@/design-system/format';
import { planDocumentReminders } from '@/maintenance/reminders';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar, getGarage } from '@/vehicle/vehicle';

jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const vehicle = {
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: null,
  fuel: null,
};
const newCar = () => addCar(vehicle)!;

beforeEach(() => setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' })));

describe('vencimentos do carro', () => {
  it('situação pela data: hoje ainda não é atrasado, sem data é "sem registro"', () => {
    const now = at(2027, 1, 20, 18);
    const status = (d: number) => documentStatus({ IPVA: d }, now, 7)[0];
    expect(status(at(2027, 1, 20))).toMatchObject({ status: 'SOON', remainingDays: 0 });
    expect(status(at(2027, 1, 19))).toMatchObject({ status: 'OVERDUE', remainingDays: -1 });
    expect(status(at(2027, 3, 1))).toMatchObject({ status: 'OK' });
    expect(documentStatus({}, now, 7).every((s) => s.status === 'UNKNOWN')).toBe(true);
  });

  it('renovar pula os anos que já passaram', () => {
    expect(nextYear(at(2027, 1, 20), at(2027, 1, 15))).toBe(at(2028, 1, 20));
    expect(nextYear(at(2024, 1, 20), at(2027, 6, 1))).toBe(at(2028, 1, 20));
  });

  it('dado salvo estranho é descartado e remover o carro leva os dele', () => {
    expect(parseDocuments('{"c":{"IPVA":5,"RENAVAM":1,"INSURANCE":"x"},"d":3}')).toEqual({
      c: { IPVA: 5 },
    });
    expect(parseDocuments('[1]')).toEqual({});
    setDocumentDue('a', 'IPVA', 10);
    setDocumentDue('b', 'IPVA', 20);
    forgetCarDocuments('a');
    expect(getDocuments()).toEqual({ b: { IPVA: 20 } });
    setDocumentDue('b', 'IPVA', null);
    expect(getDocuments()).toEqual({});
  });

  it('avisa antes e no dia, às 9h; data que já passou não agenda nada', () => {
    const id = newCar();
    const plan = (now: number) =>
      planDocumentReminders(getGarage(), { [id]: { IPVA: at(2027, 1, 20) } }, now, 7);
    expect(plan(at(2027, 1, 1)).map((r) => [r.at, r.title])).toEqual([
      [at(2027, 1, 13, 9), 'IPVA: vence em 7 dias'],
      [at(2027, 1, 20, 9), 'IPVA: vence hoje'],
    ]);
    expect(plan(at(2027, 1, 15))).toHaveLength(1);
    expect(plan(at(2027, 1, 21))).toHaveLength(0);
  });

  it('a central avisa uma vez, piora ao vencer e fecha quando a data é renovada', () => {
    const id = newCar();
    const run = (state: typeof EMPTY_STATE, dueAt: number, now: number) =>
      onMaintenance(state, getGarage(), { cars: {}, logs: [] }, DEFAULT_SETTINGS, now, {
        [id]: { IPVA: dueAt },
      });
    const due = at(2027, 1, 20);
    const soon = run(EMPTY_STATE, due, at(2027, 1, 18));
    expect(soon.fresh).toHaveLength(1);
    expect(run(soon.state, due, at(2027, 1, 18, 15)).fresh).toHaveLength(0);
    // Reabrir o app no mesmo dia não muda a hora do aviso.
    expect(run(soon.state, due, at(2027, 1, 18, 15)).state.alerts[0]?.updatedAt).toBe(
      at(2027, 1, 18),
    );
    const late = run(soon.state, due, at(2027, 1, 21));
    expect(late.fresh[0]?.title).toBe('IPVA: data vencida');
    const paid = run(late.state, at(2028, 1, 20), at(2027, 1, 22));
    expect(paid.state.alerts[0]?.status).toBe('resolved');
  });

  it('tela: anota a data, recusa data errada e renova para o ano seguinte', async () => {
    const id = newCar();
    await renderRouter('./src/app', { initialUrl: '/documentos' });
    await fireEvent.press(screen.getByTestId('document-change-IPVA'));
    await fireEvent.changeText(screen.getByTestId('document-date-IPVA'), '31/02/2027');
    await fireEvent.press(screen.getByTestId('document-save-IPVA'));
    expect(getDocuments()).toEqual({});
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    await fireEvent.changeText(
      screen.getByTestId('document-date-IPVA'),
      formatDate(today.getTime()),
    );
    await fireEvent.press(screen.getByTestId('document-save-IPVA'));
    expect(getDocuments()[id]?.IPVA).toBe(today.getTime());
    expect(screen.getByTestId('document-IPVA')).toHaveTextContent(/vence hoje/);
    await fireEvent.press(screen.getByTestId('document-renew-IPVA'));
    expect(new Date(getDocuments()[id]?.IPVA ?? 0).getFullYear()).toBe(today.getFullYear() + 1);
  });
});
