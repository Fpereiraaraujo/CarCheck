import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { copy, type ProblemSituation } from '@/copy/pt-BR';
import {
  Button,
  ErrorState,
  ReadingRow,
  SimulatedDataBanner,
  StatusBadge,
  StepList,
} from '@/design-system/components';
import { touch } from '@/design-system/tokens';

describe('componentes do design system', () => {
  it('botão tem papel, rótulo e altura mínima de 56', async () => {
    const onPress = jest.fn();
    await render(<Button label="Verificar meu carro" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Verificar meu carro' });
    const style = StyleSheet.flatten(
      (button.props as { style?: unknown }).style as Parameters<typeof StyleSheet.flatten>[0],
    );
    expect(style?.minHeight).toBeGreaterThanOrEqual(touch.buttonHeight);
  });

  it('selo de estado tem ícone e texto, não só cor', async () => {
    await render(<StatusBadge tone="attention" label="Atenção" />);
    expect(
      screen.getByTestId('status-icon-alert-circle', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByText('Atenção')).toBeTruthy();
    expect(screen.getByLabelText('Atenção')).toBeTruthy();
  });

  it('faixa de simulação aparece para SIMULATED e REPLAY e some para REAL', async () => {
    const { rerender } = await render(<SimulatedDataBanner origin="SIMULATED" />);
    expect(screen.getByText(copy.common.simulatedBanner)).toBeTruthy();
    await rerender(<SimulatedDataBanner origin="REPLAY" />);
    expect(screen.getByText(copy.common.replayBanner)).toBeTruthy();
    await rerender(<SimulatedDataBanner origin="REAL" />);
    expect(screen.queryByTestId('simulated-banner')).toBeNull();
  });

  it('leitura sem resposta aparece como texto, não como zero', async () => {
    await render(
      <ReadingRow
        label="Tensão elétrica"
        reading={{ status: 'TIMEOUT', at: 1, origin: 'SIMULATED' }}
      />,
    );
    expect(screen.getByText('Sem resposta')).toBeTruthy();
    expect(screen.queryByText(/^0/)).toBeNull();
  });

  it('lista de etapas diz em texto o estado de cada etapa', async () => {
    await render(
      <StepList
        steps={[
          { label: 'Scanner encontrado', state: 'done' },
          { label: 'Bluetooth conectado', state: 'current' },
          { label: 'Pronto', state: 'pending' },
        ]}
      />,
    );
    expect(screen.getByLabelText('Scanner encontrado: concluído')).toBeTruthy();
    expect(screen.getByLabelText('Bluetooth conectado: em andamento')).toBeTruthy();
    expect(screen.getByLabelText('Pronto: aguardando')).toBeTruthy();
  });

  it.each(Object.keys(copy.problems) as ProblemSituation[])(
    'mensagem de erro %s mostra título, explicação e ação',
    async (situation) => {
      const onAction = jest.fn();
      await render(<ErrorState situation={situation} onAction={onAction} />);
      const m = copy.problems[situation];
      expect(screen.getByText(m.title)).toBeTruthy();
      expect(screen.getByText(m.body)).toBeTruthy();
      expect(screen.getByRole('button', { name: m.action })).toBeTruthy();
    },
  );
});
