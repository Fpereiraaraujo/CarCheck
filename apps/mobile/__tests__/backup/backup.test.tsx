import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  applyValues,
  BACKUP_VERSION,
  parseBackup,
  readValues,
  serializeBackup,
  summarizeBackup,
  undoAvailableAt,
  undoRestore,
} from '@/backup/backup';
import type { PickOutcome } from '@/backup/pickBackup';
import { listTripProfiles, MemoryCarHistory, setCarHistoryForTests } from '@/carHistory/store';
import { copy } from '@/copy/pt-BR';
import { ConfirmProvider } from '@/design-system/confirm';
import { ThemeProvider } from '@/design-system/theme';
import { parseDrives } from '@/drives/driveStore';
import { BackupScreen } from '@/features/backup/BackupScreen';
import type { HistoryEntry } from '@/history/HistoryStore';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

import { profile } from '../carHistory/helpers';

let mockPick: PickOutcome = { status: 'CANCELLED' };
let mockInUse = false;
let mockFailed = false;
const mockRetry = jest.fn(() => Promise.resolve());
const mockShare = jest.fn(() => Promise.resolve('FILE'));
jest.mock('@/features/scannerTest/shareConversation', () => ({
  shareConversation: () => mockShare(),
}));
const mockImport = jest.fn(() => Promise.resolve());
const mockReload = jest.fn(() => Promise.resolve());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: () => mockReload() }));
jest.mock('@/backup/pickBackup', () => ({ pickBackupText: () => Promise.resolve(mockPick) }));
jest.mock('@/safety/SafetyWatcher', () => ({ scannerInUse: () => mockInUse }));
jest.mock('@/obd/ObdProvider', () => ({ useObd: () => ({ service: {} }) }));
jest.mock('@/history/HistoryProvider', () => ({
  useHistory: () => ({
    entries: [],
    loaded: true,
    failed: mockFailed,
    retry: mockRetry,
    importEntries: mockImport,
  }),
}));
jest.mock('@/features/shared/navigation', () => ({ useGoBack: () => jest.fn() }));

const GARAGE = JSON.stringify({
  cars: [{ id: 'c1', make: 'Kia', model: 'Cerato', year: 2011, engine: '1.6' }],
  activeId: 'c1',
});
const DRIVE = {
  id: 'd1',
  carId: 'c1',
  startedAt: 1,
  endedAt: 2,
  km: 12,
  route: [[-23.5, -46.6]],
  origin: 'REAL',
};
const RESULT = {
  id: 'r1',
  origin: 'REAL',
  finishedAt: 10,
  assessment: {},
  dtcs: [],
} as unknown as HistoryEntry['result'];

const make = () => {
  const prefs = new MemoryPreferences({
    garage: GARAGE,
    drives: JSON.stringify([DRIVE]),
    'purchase.workspace': '{"plate":"ABC1D23"}',
    'push.registration': 'segredo',
    'scanner.last': '{"id":"AA:BB"}',
  });
  return serializeBackup({
    createdAt: 1_700_000_000_000,
    values: readValues(prefs),
    history: [{ id: 'r1', savedAt: 11, result: RESULT }],
    tripProfiles: [profile({ id: 'd1' })],
  });
};

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  setCarHistoryForTests(new MemoryCarHistory());
  mockInUse = false;
  mockFailed = false;
  mockImport.mockClear();
  mockReload.mockClear();
});

describe('arquivo da cópia', () => {
  it('vai e volta, sem localização, placa, token nem scanner', () => {
    const text = make();
    expect(text).not.toMatch(/-23\.5|ABC1D23|segredo|AA:BB/);
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.problem);
    expect(summarizeBackup(parsed.backup)).toMatchObject({ cars: 1, checks: 1, expenses: 0 });
    const drives = parseDrives(parsed.backup.values.drives ?? null);
    expect(drives[0]).toMatchObject({ km: 12, route: null });
    expect(parsed.backup.history[0]).toMatchObject({ id: 'r1', savedAt: 11 });
    expect(parsed.backup.tripProfiles).toEqual([profile({ id: 'd1' })]);
  });

  it('recusa outro arquivo e versão mais nova; ignora chave e verificação estranhas', () => {
    expect(parseBackup('oi')).toEqual({ ok: false, problem: 'NOT_A_BACKUP' });
    expect(parseBackup('[]')).toEqual({ ok: false, problem: 'NOT_A_BACKUP' });
    const raw = JSON.parse(make()) as Record<string, unknown>;
    expect(parseBackup(JSON.stringify({ ...raw, version: BACKUP_VERSION + 1 }))).toEqual({
      ok: false,
      problem: 'NEWER_VERSION',
    });
    const odd = parseBackup(
      JSON.stringify({
        ...raw,
        values: { garage: GARAGE, 'push.registration': 'x', drives: 3 },
        history: [{ savedAt: 1, schema: 1, result: { id: 'x' } }, null],
      }),
    );
    if (!odd.ok) throw new Error('recusou');
    expect(Object.keys(odd.backup.values)).toEqual(['garage']);
    expect(odd.backup.history).toEqual([]);
  });

  it('cópia antiga, sem o histórico do carro, continua abrindo', () => {
    const { tripProfiles: _t, ...old } = JSON.parse(make()) as Record<string, unknown>;
    const parsed = parseBackup(JSON.stringify(old));
    if (!parsed.ok) throw new Error(parsed.problem);
    expect(parsed.backup.tripProfiles).toEqual([]);
  });

  it('restaurar troca tudo e dá para desfazer, com o traçado de volta', () => {
    const prefs = new MemoryPreferences({ expenses: '[1]', drives: JSON.stringify([DRIVE]) });
    applyValues(prefs, { garage: GARAGE }, 99);
    expect(prefs.get('garage')).toBe(GARAGE);
    expect(prefs.get('expenses')).toBeNull();
    expect(undoAvailableAt(prefs)).toBe(99);
    expect(undoRestore(prefs)).toBe(true);
    expect(prefs.get('garage')).toBeNull();
    expect(prefs.get('expenses')).toBe('[1]');
    expect(prefs.get('drives')).toContain('-23.5');
    expect(undoRestore(prefs)).toBe(false);
  });
});

describe('tela', () => {
  const show = () =>
    render(
      <ThemeProvider>
        <ConfirmProvider>
          <BackupScreen />
        </ConfirmProvider>
      </ThemeProvider>,
    );

  it('mostra o que tem no arquivo e só troca depois de confirmar', async () => {
    mockPick = { status: 'TEXT', text: make() };
    await show();
    await fireEvent.press(screen.getByTestId('backup-choose'));
    expect(await screen.findByTestId('backup-found')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('backup-restore'));
    expect(preferences().get('garage')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.backup.restoreAction }));
    expect(preferences().get('garage')).toBe(GARAGE);
    expect(mockImport).toHaveBeenCalled();
    expect(await listTripProfiles('c1')).toHaveLength(1);
    expect(mockReload).toHaveBeenCalled();
  });

  it('com o scanner em uso, não troca nada', async () => {
    mockPick = { status: 'TEXT', text: make() };
    mockInUse = true;
    await show();
    await fireEvent.press(screen.getByTestId('backup-choose'));
    await fireEvent.press(await screen.findByTestId('backup-restore'));
    await fireEvent.press(screen.getByRole('button', { name: copy.backup.restoreAction }));
    expect(screen.getByText(copy.backup.inUse)).toBeTruthy();
    expect(preferences().get('garage')).toBeNull();
  });

  it('banco cheio na restauração: avisa e não troca nada', async () => {
    mockPick = { status: 'TEXT', text: make() };
    mockImport.mockRejectedValueOnce(new Error('disk full'));
    await show();
    await fireEvent.press(screen.getByTestId('backup-choose'));
    await fireEvent.press(await screen.findByTestId('backup-restore'));
    await fireEvent.press(screen.getByRole('button', { name: copy.backup.restoreAction }));
    expect(await screen.findByText(copy.backup.restoreFailed)).toBeTruthy();
    expect(preferences().get('garage')).toBeNull();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('histórico ilegível: não gera uma cópia sem as verificações', async () => {
    mockFailed = true;
    await show();
    await fireEvent.press(screen.getByRole('button', { name: copy.backup.save }));
    expect(await screen.findByText(copy.backup.historyFailed)).toBeTruthy();
    expect(mockRetry).toHaveBeenCalled();
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('histórico do carro ilegível: também não gera uma cópia incompleta', async () => {
    const broken = new MemoryCarHistory();
    broken.list = () => Promise.reject(new Error('busy'));
    setCarHistoryForTests(broken);
    await show();
    await fireEvent.press(screen.getByRole('button', { name: copy.backup.save }));
    expect(await screen.findByText(copy.backup.historyFailed)).toBeTruthy();
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('arquivo errado: explica', async () => {
    mockPick = { status: 'TEXT', text: 'foto' };
    await show();
    await fireEvent.press(screen.getByTestId('backup-choose'));
    expect(await screen.findByText(copy.backup.problems.NOT_A_BACKUP)).toBeTruthy();
  });
});
