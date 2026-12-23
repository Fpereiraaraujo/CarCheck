import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { RepairQuoteCard } from '@/features/fault/RepairQuoteCard';
import { PurchaseComparisonCard } from '@/features/purchase/PurchaseComparisonCard';
import { emptyDraft } from '@/features/purchase/purchaseDraft';
import { RecordingComparisonCard } from '@/features/recordings/RecordingComparisonCard';
import type { LiveRecording } from '@/obd/liveRecording';

describe('controles das melhorias locais', () => {
  it('orçamentos são informados, compara valores e não aceita entrada inválida', async () => {
    await render(<RepairQuoteCard />);
    await fireEvent.press(screen.getByRole('button', { name: copy.benchmark.quoteTitle }));
    await fireEvent.changeText(screen.getByTestId('quote-first'), '500,00');
    await fireEvent.changeText(screen.getByTestId('quote-second'), '350,50');
    expect(screen.getByTestId('quote-difference')).toHaveTextContent(
      copy.benchmark.quoteDifference('R$ 149,50'),
    );
    await fireEvent.changeText(screen.getByTestId('quote-first'), 'errado');
    expect(screen.queryByTestId('quote-difference')).toBeNull();
    expect(screen.getByText(copy.benchmark.quoteInvalid)).toBeTruthy();
  });

  it('compara o candidato ativo com outro sem trocar a inspeção e sem exibir placa', async () => {
    const a = { ...emptyDraft(1), nickname: 'Carro A', askingPrice: '40.000,00' };
    const b = { ...emptyDraft(2), nickname: 'Carro B', askingPrice: '55.000,00', plate: 'ABC1D23' };
    await render(<PurchaseComparisonCard active={a} candidates={[a, b]} />);
    await fireEvent.press(screen.getByRole('button', { name: copy.benchmark.candidateCompare }));
    await fireEvent.press(screen.getByTestId(`purchase-compare-choice-${b.id}`));
    expect(screen.getByText('R$ 40.000,00')).toBeTruthy();
    expect(screen.getByText('R$ 55.000,00')).toBeTruthy();
    expect(screen.queryByText('ABC1D23')).toBeNull();
  });

  it('somente dois sensores distintos criam a sobreposição', async () => {
    const recording: LiveRecording = {
      id: 'rec',
      startedAt: 0,
      endedAt: 3000,
      carId: 'car',
      carName: null,
      origin: 'SIMULATED',
      end: 'USER',
      samples: {
        ENGINE_RPM: [
          { at: 0, value: 800 },
          { at: 1000, value: 900 },
        ],
        COOLANT_TEMP: [
          { at: 0, value: 80 },
          { at: 1000, value: 81 },
        ],
        THROTTLE_POS: [{ at: 0, value: null }],
      },
    };
    await render(<RecordingComparisonCard recording={recording} />);
    expect(screen.queryByTestId('compare-graph')).toBeNull();
    await fireEvent.press(screen.getByTestId('compare-first-ENGINE_RPM'));
    expect(screen.queryByTestId('compare-second-ENGINE_RPM')).toBeNull();
    expect(screen.queryByTestId('compare-second-THROTTLE_POS')).toBeNull();
    await fireEvent.press(screen.getByTestId('compare-second-COOLANT_TEMP'));
    expect(screen.getByTestId('compare-graph', { includeHiddenElements: true })).toBeTruthy();
  });
});
