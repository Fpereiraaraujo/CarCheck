import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, StatusBadge } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';

import { assessmentBadges } from '../result/assessmentView';

export function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const { entries } = useHistory();
  const { connection } = state;
  // A última verificação vem do histórico (sobrevive a fechar o app).
  const last = entries[0] ?? null;
  const lastResult = last?.result ?? null;
  const connected = connection.step === 'READY';

  const [onboarded] = useState(() => preferences().get('onboarding.done') === '1');

  const startCheck = () => {
    if (connected) {
      service.runDiagnostic();
      router.push('/diagnostico');
    } else {
      router.push('/conexao');
    }
  };

  if (!onboarded) return <Redirect href="/boas-vindas" />;

  return (
    <Screen origin={state.origin} inTabs testID="home-screen">
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="car-sport" size={36} color={colors.primary} />
        </View>
        <AppText variant="display" accessibilityRole="header" color={colors.textOnPrimary}>
          {copy.home.greeting}
        </AppText>
        <AppText variant="subtitle" color={colors.onPrimarySoft}>
          {copy.home.subtitle}
        </AppText>
        <Button
          label={copy.home.checkCar}
          onPress={startCheck}
          testID="home-check"
          variant="onPrimary"
          icon="speedometer-outline"
        />
      </View>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.home.scannerTitle}
        </AppText>
        {connected ? (
          <>
            <StatusBadge tone="ok" label={copy.home.scannerConnected(connection.device.name)} />
            <Button
              label={copy.live.open}
              variant="secondary"
              onPress={() => router.push('/ao-vivo')}
            />
          </>
        ) : (
          <StatusBadge tone="neutral" label={copy.home.scannerDisconnected} />
        )}
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.home.lastCheckTitle}
        </AppText>
        {lastResult ? (
          <>
            <View style={styles.badges}>
              {assessmentBadges(lastResult.assessment).map((b) => (
                <StatusBadge key={b.label} tone={b.tone} label={b.label} />
              ))}
            </View>
            <AppText color={colors.textSecondary}>
              {copy.home.lastCheckAt(formatDateTime(lastResult.finishedAt))}
            </AppText>
            <Button
              label={copy.home.seeResult}
              variant="secondary"
              onPress={() =>
                last && router.push({ pathname: '/historico/[id]', params: { id: last.id } })
              }
            />
          </>
        ) : (
          <AppText color={colors.textSecondary}>{copy.home.lastCheckEmpty}</AppText>
        )}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, shadows }) => ({
  hero: {
    gap: spacing.sm,
    marginTop: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    ...shadows.card,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    marginBottom: spacing.xs,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
