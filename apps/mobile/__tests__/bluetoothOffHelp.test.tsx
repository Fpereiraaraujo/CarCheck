import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { BluetoothOffHelp } from '@/features/connection/BluetoothOffHelp';
import * as adapter from '@/native/bluetoothAdapter';

jest.mock('@/native/bluetoothAdapter');
const mocked = jest.mocked(adapter);
const text = copy.connection.bluetoothOff;

beforeEach(() => {
  mocked.canTurnBluetoothOn.mockReturnValue(true);
  mocked.readAdapterInfo.mockResolvedValue({ present: true, state: 10, paired: ['OBDII'] });
});

it('mostra o estado e os pareados que o Android informa', async () => {
  await render(<BluetoothOffHelp onReady={jest.fn()} />);
  expect(await screen.findByText(`${text.adapter}: Desligado`)).toBeTruthy();
  expect(screen.getByText(`${text.paired}: OBDII`)).toBeTruthy();
});

it('ligou: volta a procurar o scanner', async () => {
  mocked.turnBluetoothOn.mockResolvedValue(true);
  const onReady = jest.fn();
  await render(<BluetoothOffHelp onReady={onReady} />);
  await fireEvent.press(await screen.findByText(text.turnOn));
  await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
});

it('não ligou: diz isso e não procura', async () => {
  mocked.turnBluetoothOn.mockResolvedValue(false);
  const onReady = jest.fn();
  await render(<BluetoothOffHelp onReady={onReady} />);
  await fireEvent.press(await screen.findByText(text.turnOn));
  expect(await screen.findByText(text.failed)).toBeTruthy();
  expect(onReady).not.toHaveBeenCalled();
});

it('no Android 12 ou mais novo não aparece', async () => {
  mocked.canTurnBluetoothOn.mockReturnValue(false);
  await render(<BluetoothOffHelp onReady={jest.fn()} />);
  expect(screen.queryByTestId('bluetooth-off-help')).toBeNull();
});
