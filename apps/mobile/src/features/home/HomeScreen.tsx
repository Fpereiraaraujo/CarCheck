import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, StatusBadge } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { colors, spacing } from '@/design-system/tokens';
import { useObd } from '@/obd/ObdProvider';

import { assessmentBadges } from '../result/assessmentView';

export function HomeScreen() {
  const router = useRouter();
  const { state, service } = useObd();
  const { connection, lastResult } = state;
  const connected = connection.step === 'READY';

  const startCheck = () => {
    if (connected) {
      service.runDiagnostic();
      router.push('/diagnostico');
    } else {
      router.push('/conexao');
    }
  };

  return (
    <Screen origin={state.origin} testID="home-screen">
      <View style={styles.hero}>
        <AppText variant="display" accessibilityRole="header">
          {copy.home.greeting}
        </AppText>
        <AppText variant="subtitle" color={colors.textSecondary}>
          {copy.home.subtitle}
        </AppText>
      </View>

      <Button label={copy.home.checkCar} onPress={startCheck} testID="home-check" />

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.home.scannerTitle}
        </AppText>
        {connected ? (
          <StatusBadge tone="ok" label={copy.home.scannerConnected(connection.device.name)} />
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
              onPress={() => router.push('/resultado')}
            />
          </>
        ) : (
          <AppText color={colors.textSecondary}>{copy.home.lastCheckEmpty}</AppText>
        )}
      </Card>

      <Button label={copy.home.help} variant="ghost" onPress={() => router.push('/ajuda')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.xs, marginTop: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
