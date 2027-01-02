import { useEffect, useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card } from '@/design-system/components';
import { useTheme } from '@/design-system/theme';
import {
  canTurnBluetoothOn,
  readAdapterInfo,
  turnBluetoothOn,
  type AdapterInfo,
} from '@/native/bluetoothAdapter';

const text = copy.connection.bluetoothOff;

/**
 * Ajuda para aparelhos antigos (multimídias com Android até o 11): liga o Bluetooth pelo
 * aplicativo e mostra o que o Android informa. Em celulares mais novos não aparece.
 */
export function BluetoothOffHelp({ onReady }: { onReady: () => void }) {
  const { colors } = useTheme();
  const [info, setInfo] = useState<AdapterInfo | null>(null);
  const [status, setStatus] = useState<'idle' | 'busy' | 'failed'>('idle');
  const supported = canTurnBluetoothOn();

  useEffect(() => {
    if (!supported) return;
    let alive = true;
    void readAdapterInfo().then((next) => {
      if (alive) setInfo(next);
    });
    return () => {
      alive = false;
    };
  }, [supported, status]);

  if (!supported) return null;

  const turnOn = async () => {
    setStatus('busy');
    if (await turnBluetoothOn()) onReady();
    else setStatus('failed');
  };

  const adapter = !info
    ? text.unknown
    : !info.present
      ? text.noAdapter
      : (text.states[info.state] ?? text.unknown);
  const paired = info?.paired.map((name) => name.trim() || text.unnamed).join(', ');

  return (
    <Card testID="bluetooth-off-help">
      <Button
        label={status === 'busy' ? text.turningOn : text.turnOn}
        disabled={status === 'busy'}
        onPress={() => void turnOn()}
      />
      {status === 'failed' ? <AppText>{text.failed}</AppText> : null}
      <AppText variant="subtitle" accessibilityRole="header">
        {text.title}
      </AppText>
      <AppText>{`${text.adapter}: ${adapter}`}</AppText>
      <AppText>{`${text.paired}: ${paired || text.nonePaired}`}</AppText>
      <AppText color={colors.textSecondary}>{text.body}</AppText>
    </Card>
  );
}
