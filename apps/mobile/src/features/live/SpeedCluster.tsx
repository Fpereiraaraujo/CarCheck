import type { Reading } from '@carcheck/obd-core';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { formatNumber, formatReading } from '@/design-system/format';

import { shownValue } from './LiveTile';
import { Tachometer } from './Tachometer';

/**
 * Painel do Ao vivo: velocidade no centro e a rotação no arco, como no carro. Cada uma chega num
 * momento do rodízio; se qualquer uma envelhecer, o mostrador apaga, e a velocidade antiga também
 * aparece marcada por escrito (nunca passa por atual com o carro andando).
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
  size: number;
  running: boolean;
  onOpen: () => void;
}) {
  const s = shownValue(speed);
  const r = shownValue(rpm);
  const speedText = speed ? formatReading(speed).text : copy.common.notRequested;
  const rpmText = rpm ? formatReading(rpm).text : copy.common.notRequested;
  const label = `${copy.live.tiles.VEHICLE_SPEED}: ${speedText}. ${copy.result.readings.ENGINE_RPM}: ${rpmText}`;
  const unit = s?.stale ? `${copy.live.speedUnit} (${copy.common.stale})` : copy.live.speedUnit;
  return (
    <View testID="live-gauges">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={copy.sensor.details}
        onPress={onOpen}
        testID="live-gauges-open"
      >
        <Tachometer
          value={r?.value ?? null}
          size={size}
          valueText={s ? formatNumber(s.value, s.unit) : '—'}
          unitText={s || !speed ? unit : speedText}
          subText={r ? copy.live.rpmShort(formatNumber(r.value, r.unit)) : rpmText}
          caption={copy.live.rpmCaption}
          stale={!running || (s?.stale ?? false) || (r?.stale ?? false)}
          accessibilityLabel={label}
          testID="live-ENGINE_RPM"
        />
      </Pressable>
    </View>
  );
}
