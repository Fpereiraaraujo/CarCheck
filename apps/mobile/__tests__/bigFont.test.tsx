import { render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { LiveTile } from '@/features/live/LiveTile';
import { SystemTiles } from '@/features/result/SystemTiles';

const window = Dimensions.get('window');
const at = (fontScale: number) =>
  Dimensions.set({ window: { ...window, fontScale }, screen: { ...window, fontScale } });
const show = () =>
  render(
    <>
      <SystemTiles
        cards={[
          {
            key: 'battery',
            icon: 'flash-outline',
            title: 'Carga da bateria',
            detail: '12,6 V',
            short: '12,6',
            unit: 'V',
            chip: 'Normal',
            tone: 'ok',
          },
          {
            key: 'cooling',
            icon: 'thermometer-outline',
            title: 'Arrefecimento',
            detail: '92 °C',
            short: '92',
            unit: '°C',
            chip: 'Normal',
            tone: 'ok',
          },
        ]}
      />
      <LiveTile
        request="CONTROL_MODULE_VOLTAGE"
        reading={undefined}
        trend={[]}
        graph="bar"
        onOpen={() => undefined}
      />
    </>,
  );
const lines = (text: string) => screen.getByText(text).props.numberOfLines as number;

describe('nomes dos blocos com letra aumentada', () => {
  afterEach(() => at(window.fontScale));

  it.each([
    [1, 1],
    [1.3, 2],
    [1.5, 2],
  ])('letra em %sx: até %s linha(s)', async (scale, max) => {
    at(scale);
    await show();
    expect(lines('Carga da bateria')).toBe(max);
    // Uma palavra só nunca quebra no meio: fica em uma linha e diminui até caber.
    expect(lines('Arrefecimento')).toBe(1);
    expect(screen.getByText('Arrefecimento').props.adjustsFontSizeToFit).toBe(true);
    expect(lines(copy.live.tiles.CONTROL_MODULE_VOLTAGE)).toBe(max);
  });
});
