import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { Conversation } from '@/features/ai/Conversation';
import { askIntelligence, reportAnswer, sendFeedback, type AiAnswer } from '@/intelligence/client';
import type { VehicleContext } from '@/intelligence/context';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

jest.mock('@/intelligence/client', () => ({
  gatewayUrl: () => 'https://servidor.example',
  askIntelligence: jest.fn(),
  sendFeedback: jest.fn(() => Promise.resolve()),
  reportAnswer: jest.fn(() => Promise.resolve()),
}));

const asked = jest.mocked(askIntelligence);
const a = copy.ai.intelligence;

const context: VehicleContext = {
  version: 1,
  vehicle: { make: 'Kia', model: 'Cerato', year: 2011, engine: '1.6', fuel: 'GASOLINE' },
  checkedAt: 1,
  connected: false,
  completeness: null,
  execution: null,
  severity: null,
  evidence: [
    {
      id: 'scanner:voltage',
      label: 'Tensão da bateria',
      status: 'OK',
      at: 1,
      source: 'SCANNER',
      value: 12.6,
      unit: 'volt',
      kind: 'MEASURED',
    },
  ],
  limitations: [],
};

const answer = (over: Partial<AiAnswer> = {}): AiAnswer => ({
  summary: 'A bateria marcou 12,6 V.',
  findings: ['Tensão lida com o motor desligado'],
  evidence: ['scanner:voltage'],
  possibleCauses: [],
  recommendedChecks: [],
  missingData: [],
  limitations: [],
  followUps: ['E o alternador?'],
  requestId: 'r1',
  generatedAt: 10,
  model: 'teste',
  promptVersion: 'teste',
  ...over,
});

const show = () =>
  render(
    <ThemeProvider>
      <Conversation vehicleId="car-a" context={context} focus={undefined} />
    </ThemeProvider>,
  );
const ask = async (text: string) => {
  await fireEvent.changeText(screen.getByTestId('ai-question'), text);
  await fireEvent.press(screen.getByTestId('ai-send'));
};

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences());
  asked.mockReset();
});

it('mostra a resposta, os dados usados e segue a conversa com os turnos anteriores', async () => {
  asked.mockResolvedValueOnce(answer());
  await show();
  expect(screen.getByText(a.consent)).toBeTruthy();
  // Nada a digitar além da pergunta.
  expect(screen.queryByText(/código de acesso/i)).toBeNull();
  await ask('A bateria está boa?');
  expect(await screen.findByText('A bateria marcou 12,6 V.')).toBeTruthy();
  expect(asked.mock.calls[0]?.[5]).toEqual([]);

  // O detalhe começa fechado: primeiro a resposta.
  expect(screen.queryByText(a.sources)).toBeNull();
  await fireEvent.press(screen.getByTestId('ai-details-r1'));
  expect(screen.getByText(/Tensão da bateria: 12,6/)).toBeTruthy();

  asked.mockResolvedValueOnce(answer({ requestId: 'r2', summary: 'Não foi lido.', followUps: [] }));
  await fireEvent.press(screen.getByRole('button', { name: 'E o alternador?' }));
  expect(await screen.findByText('Não foi lido.')).toBeTruthy();
  expect(asked.mock.calls[1]?.[3]).toBe('E o alternador?');
  expect(asked.mock.calls[1]?.[5]).toEqual([
    { question: 'A bateria está boa?', answer: 'A bateria marcou 12,6 V.' },
  ]);

  await fireEvent.press(screen.getAllByRole('button', { name: a.chat.good })[0]!);
  expect(await screen.findByText(a.feedbackSaved)).toBeTruthy();
  expect(jest.mocked(sendFeedback)).toHaveBeenCalledWith('https://servidor.example', 'r1', true);
});

it('denuncia a resposta sem sair do app e só depois de escolher o motivo', async () => {
  asked.mockResolvedValueOnce(answer());
  await show();
  await ask('A bateria está boa?');
  await fireEvent.press(await screen.findByRole('button', { name: a.report.action }));
  expect(screen.getByText(a.report.privacy)).toBeTruthy();
  expect(jest.mocked(reportAnswer)).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: a.report.reasons.DANGEROUS }));
  expect(await screen.findByText(a.report.sent)).toBeTruthy();
  expect(jest.mocked(reportAnswer)).toHaveBeenCalledWith(
    'https://servidor.example',
    'r1',
    'DANGEROUS',
    'A bateria marcou 12,6 V.',
  );
});

it('sem resposta mantém a pergunta e deixa tentar de novo', async () => {
  asked.mockRejectedValueOnce(new Error('UNAVAILABLE'));
  await show();
  await ask('E o óleo?');
  expect(await screen.findByText(a.failure)).toBeTruthy();
  expect(screen.getByText('E o óleo?')).toBeTruthy();
  asked.mockResolvedValueOnce(answer({ summary: 'O manual é que vale.' }));
  await fireEvent.press(screen.getByRole('button', { name: a.chat.retry }));
  expect(await screen.findByText('O manual é que vale.')).toBeTruthy();
  expect(screen.queryByText(a.failure)).toBeNull();
});

it('parar cancela sem mostrar erro', async () => {
  asked.mockImplementationOnce(
    (...args) =>
      new Promise((_resolve, reject) => {
        args[6].addEventListener('abort', () => reject(new Error('Aborted')));
      }),
  );
  await show();
  await ask('Oi');
  expect(screen.getByTestId('ai-pending')).toBeTruthy();
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: a.chat.stop }));
  });
  expect(screen.queryByTestId('ai-pending')).toBeNull();
  expect(screen.queryByTestId('ai-failed')).toBeNull();
});
