import { LIVE_READINGS, type Reading } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ErrorState, Screen, Sparkline } from '@/design-system/components';
import { formatReading } from '@/design-system/format';
import { radius, spacing, type IconName } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useObd } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';
import { appendLiveSample, EMPTY_LIVE_HISTORY } from './liveHistory';

const pad = (n: number) => String(n).padStart(2, '0');
const clockTime = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const LIVE_ICONS: Record<(typeof LIVE_READINGS)[number], IconName> = {
  ENGINE_RPM: 'sync-outline',
  VEHICLE_SPEED: 'speedometer-outline',
  COOLANT_TEMP: 'thermometer-outline',
  ENGINE_LOAD: 'barbell-outline',
  THROTTLE_POS: 'trending-up-outline',
  CONTROL_MODULE_VOLTAGE: 'battery-charging-outline',
};

function LiveTile({
  icon,
  label,
  reading,
  trend,
  testID,
}: {
  icon: IconName;
  label: string;
  reading: Reading<number> | undefined;
  trend: readonly (number | null)[];
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { text, available } = reading
    ? formatReading(reading)
    : { text: copy.common.notRequested, available: false };
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${text}`}>
      <View style={styles.tileHead}>
        <Ionicons name={icon} size={20} color={colors.accent} importantForAccessibility="no" />
        <AppText variant="caption" color={colors.textSecondary} style={styles.flex}>
          {label}
        </AppText>
      </View>
      <AppText
        variant={available ? 'title' : 'body'}
        color={available ? colors.text : colors.textSecondary}
      >
        {text}
      </AppText>
      <Sparkline values={trend} testID={`${testID}-trend`} />
    </View>
  );
}

/** Leituras do motor em tempo real, só com o carro parado. Valor ausente nunca vira zero. */
export function LiveScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const { live, connection } = state;
  const connected = connection.step === 'READY';

  useEffect(() => {
    service.startLive();
    return () => service.stopLive();
  }, [service]);

  const snapshot =
    live.status === 'RUNNING' || live.status === 'PAUSED_MOVING' ? live.snapshot : null;

  // Histórico curto para os mini-gráficos, atualizado durante a renderização quando chega
  // leitura nova (padrão do React para estado derivado de props).
  const [history, setHistory] = useState(EMPTY_LIVE_HISTORY);
  if (snapshot && snapshot.at !== history.at) {
    setHistory(appendLiveSample(history, snapshot, LIVE_READINGS));
  }

  let body;
  if (live.status === 'FAILED') {
    body = <ErrorState situation={live.code} onAction={() => router.replace('/conexao')} />;
  } else if (!connected && live.status !== 'PAUSED_MOVING') {
    body = (
      <Card>
        <AppText>{copy.live.notConnected}</AppText>
        <Button label={copy.live.connect} onPress={() => router.replace('/conexao')} />
      </Card>
    );
  } else {
    body = (
      <>
        {live.status === 'PAUSED_MOVING' ? (
          <Card testID="live-paused">
            <AppText
              variant="subtitle"
              accessibilityRole="header"
              color={statusPalette.attention.foreground}
            >
              {copy.live.pausedTitle}
            </AppText>
            <AppText>{copy.live.pausedBody}</AppText>
          </Card>
        ) : null}
        {snapshot ? (
          <>
            <View style={styles.grid} testID="live-grid">
              {LIVE_READINGS.map((request) => (
                <LiveTile
                  key={request}
                  icon={LIVE_ICONS[request]}
                  label={copy.result.readings[request] ?? request}
                  reading={snapshot.readings[request]}
                  trend={history.series[request] ?? []}
                  testID={`live-${request}`}
                />
              ))}
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {copy.live.updatedAt(clockTime(snapshot.at))}
            </AppText>
          </>
        ) : live.status === 'RUNNING' ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <AppText color={colors.textSecondary}>{copy.live.starting}</AppText>
          </View>
        ) : (
          <AppText color={colors.textSecondary}>{copy.live.stoppedBody}</AppText>
        )}
      </>
    );
  }

  const footer =
    connected && live.status === 'RUNNING' ? (
      <Button label={copy.live.stop} variant="secondary" onPress={() => service.stopLive()} />
    ) : connected && live.status !== 'FAILED' ? (
      <Button label={copy.live.resume} onPress={() => service.startLive()} />
    ) : undefined;

  return (
    <Screen
      title={copy.live.title}
      origin={state.origin}
      onBack={goBack}
      footer={footer}
      testID="live-screen"
    >
      <AppText color={colors.textSecondary}>{copy.live.intro}</AppText>
      {body}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 96,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
}));
