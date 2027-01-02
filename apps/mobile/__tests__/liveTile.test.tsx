import type { Reading } from '@carcheck/obd-core';
import { render, screen } from '@testing-library/react-native';

import { LiveTile } from '@/features/live/LiveTile';

const ok = (value: number, unit: 'celsius' | 'volt' | 'percent'): Reading<number> => ({
  status: 'OK',
  value,
  unit,
  kind: 'MEASURED',
  at: 1,
  origin: 'REAL',
  ecu: null,
  raw: '',
});
const tile = (request: Parameters<typeof LiveTile>[0]['request'], reading?: Reading<number>) => (
  <LiveTile request={request} reading={reading} trend={[]} onOpen={() => undefined} />
);

describe('indicador do Ao vivo', () => {
  it('fora da referência genérica avisa por escrito', async () => {
    await render(tile('COOLANT_TEMP', ok(115, 'celsius')));
    expect(screen.getByLabelText(/115 °C\. Alta$/)).toBeTruthy();
    await screen.unmount();
    await render(tile('CONTROL_MODULE_VOLTAGE', ok(11.6, 'volt')));
    expect(screen.getByText('Baixa')).toBeTruthy();
  });

  it('na referência diz Normal; leitura antiga ou parada não ganha o selo', async () => {
    await render(tile('COOLANT_TEMP', ok(90, 'celsius')));
    expect(screen.getByText('Normal')).toBeTruthy();
    await screen.unmount();
    await render(
      tile('COOLANT_TEMP', {
        status: 'STALE',
        lastValue: 90,
        unit: 'celsius',
        lastAt: 1,
        origin: 'REAL',
      }),
    );
    expect(screen.queryByText('Normal')).toBeNull();
  });

  it('sensor sem referência não ganha julgamento', async () => {
    await render(tile('ENGINE_LOAD', ok(98, 'percent')));
    expect(screen.queryByText(/Alta|Normal|Referência/)).toBeNull();
  });

  it('sem leitura é "—", nunca zero', async () => {
    await render(tile('COOLANT_TEMP'));
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });
});
