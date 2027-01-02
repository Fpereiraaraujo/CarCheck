import type { LiveRequest, Reading } from '@carcheck/obd-core';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { formatNumber, formatReading } from '@/design-system/format';
import { makeStyles } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';

import { shownValue } from './LiveTile';
import { Tachometer } from './Tachometer';

/** Espaço de cada lado do mostrador dentro do cartão. */
const CARD_PAD = spacing.sm;

/** Largura do mostrador quando dois cartões dividem `room`. */
export const dialSize = (room: number, max: number) =>
  Math.min(max, Math.floor((room - spacing.sm) / 2 - 2 * CARD_PAD - 2));

/**
 * Painel do Ao vivo: rotação e velocidade lado a lado. Cada uma chega num momento do rodízio; a que
 * envelhecer apaga o próprio mostrador e aparece marcada por escrito (nunca passa por atual com o
 * carro andando).
 */
export function SpeedCluster({
  speed,
  rpm,
  size,
  running,
  onOpen,
}: {
  speed: Reading<number> | undefined;
  rpm: Reading<number> | undefined;
  /** Diâmetro de cada mostrador. */
  size: number;
  running: boolean;
  onOpen: (request: LiveRequest) => void;
}) {
  const styles = useStyles();
  const dial = (
    request: 'ENGINE_RPM' | 'VEHICLE_SPEED',
    reading: Reading<number> | undefined,
    openID: string,
    scale: { max: number; majorStep: number; maxText: string; unit: string },
  ) => {
    const v = shownValue(reading);
    const text = reading ? formatReading(reading).text : copy.common.notRequested;
    const label = `${copy.result.readings[request]}: ${text}`;
    const { unit, ...marks } = scale;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={copy.sensor.details}
        onPress={() => onOpen(request)}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        testID={openID}
      >
        <Tachometer
          {...marks}
          value={v?.value ?? null}
          size={size}
          valueText={v ? formatNumber(v.value, v.unit) : '—'}
          unitText={v?.stale ? `${unit} (${copy.common.stale})` : v || !reading ? unit : text}
          caption={copy.live.tiles[request]}
          stale={!running || (v?.stale ?? false)}
          accessibilityLabel={label}
          testID={`live-${request}`}
        />
      </Pressable>
    );
  };
  return (
    <View style={styles.row} testID="live-gauges">
      {dial('ENGINE_RPM', rpm, 'live-gauges-open', {
        max: 7000,
        majorStep: 1000,
        maxText: copy.live.rpmMax,
        unit: copy.live.rpmUnit,
      })}
      {dial('VEHICLE_SPEED', speed, 'live-speed-open', {
        max: 220,
        majorStep: 20,
        maxText: copy.live.speedMax,
        unit: copy.live.speedUnit,
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', gap: spacing.sm },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: CARD_PAD,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.8 },
}));
