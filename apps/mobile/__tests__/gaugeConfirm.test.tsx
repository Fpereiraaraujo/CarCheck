import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { Gauge, gaugeFraction } from '@/design-system/components';
import { ConfirmProvider, useConfirmDestructive } from '@/design-system/confirm';
import { copy } from '@/copy/pt-BR';

describe('medidor circular', () => {
  it('fração encosta nos limites da faixa', () => {
    expect(gaugeFraction(3500, 0, 7000)).toBe(0.5);
    expect(gaugeFraction(-10, 0, 7000)).toBe(0);
    expect(gaugeFraction(9000, 0, 7000)).toBe(1);
    expect(gaugeFraction(5, 10, 10)).toBe(0);
  });

  it('valor ausente desenha só o trilho (nunca ponteiro em zero)', async () => {
    await render(<Gauge fraction={null} testID="g" accessibilityLabel="Rotação: Sem resposta" />);
    expect(screen.getByLabelText('Rotação: Sem resposta')).toBeTruthy();
    expect(screen.queryByTestId('g-fill', { includeHiddenElements: true })).toBeNull();
  });

  it('valor presente desenha o preenchimento', async () => {
    await render(<Gauge fraction={0.4} testID="g" />);
    expect(screen.getByTestId('g-fill', { includeHiddenElements: true })).toBeTruthy();
  });
});

function Remover({ onConfirm }: { onConfirm: () => void }) {
  const confirm = useConfirmDestructive();
  return (
    <Pressable
      onPress={() => confirm('Apagar esta verificação?', 'Não dá para desfazer.', onConfirm)}
    >
      <Text>abrir</Text>
    </Pressable>
  );
}

describe('janela de confirmação', () => {
  it('só apaga depois de confirmar, e cancelar fecha sem apagar', async () => {
    const onConfirm = jest.fn();
    await render(
      <ConfirmProvider>
        <Remover onConfirm={onConfirm} />
      </ConfirmProvider>,
    );
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();

    await fireEvent.press(screen.getByText('abrir'));
    expect(screen.getByText('Apagar esta verificação?')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: copy.history.cancel }).at(-1)!);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();

    await fireEvent.press(screen.getByText('abrir'));
    await fireEvent.press(screen.getByTestId('confirm-yes'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
  });
});
