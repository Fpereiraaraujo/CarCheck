import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  ActionTile,
  AppText,
  Button,
  Card,
  HeroCard,
  IconBadge,
  Screen,
  StatusBadge,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { assessmentBadges } from '../result/assessmentView';
import { vehicleDetails } from '../vehicle/vehicleText';

export function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const { entries } = useHistory();
  const vehicle = useVehicle();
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

  const name = vehicle ? vehicleName(vehicle) : null;
  const details = vehicle ? vehicleDetails(vehicle) : '';

  return (
    <Screen origin={state.origin} inTabs testID="home-screen">
      <View style={styles.brand} accessibilityRole="header" accessibilityLabel="CarCheck">
        <Ionicons name="car-sport-outline" size={26} color={colors.accent} />
        <AppText variant="subtitle">CarCheck</AppText>
      </View>

      <HeroCard testID="home-hero">
        <View style={styles.heroRow}>
          <View style={styles.flex}>
            <AppText variant="display" accessibilityRole="header" color={colors.textOnPrimary}>
              {copy.home.greeting}
            </AppText>
            <AppText variant="subtitle" color={colors.onPrimarySoft}>
              {copy.home.subtitle}
            </AppText>
          </View>
          <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
            <Ionicons name="car-sport" size={44} color={colors.textOnPrimary} />
          </View>
        </View>
        <Button
          label={copy.home.checkCar}
          onPress={startCheck}
          testID="home-check"
          variant="onPrimary"
          icon={connected ? 'speedometer-outline' : 'bluetooth'}
        />
      </HeroCard>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? copy.home.openVehicle(name) : copy.home.vehicleEmpty}
        onPress={() => router.navigate('/meu-carro')}
        style={({ pressed }) => [
          styles.vehicle,
          pressed && { backgroundColor: colors.primarySoft },
        ]}
        testID="home-vehicle"
      >
        <IconBadge name="car-sport" size={52} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{name ?? copy.home.vehicleEmpty}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {name ? details : copy.home.vehicleEmptyHint}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.textSecondary} />
      </Pressable>

      <View style={styles.grid}>
        <ActionTile
          icon="pulse"
          label={copy.home.tiles.live}
          onPress={() => router.push('/ao-vivo')}
        />
        <ActionTile
          icon="time-outline"
          label={copy.home.tiles.history}
          onPress={() => router.navigate('/historico')}
        />
        <ActionTile
          icon="car-outline"
          label={copy.home.tiles.vehicle}
          onPress={() => router.navigate('/meu-carro')}
        />
        <ActionTile
          icon="help-buoy-outline"
          label={copy.home.tiles.help}
          onPress={() => router.navigate('/ajuda')}
        />
      </View>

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
              {lastResult.origin !== 'REAL' ? (
                <StatusBadge tone="simulated" label={copy.history.simulated} />
              ) : null}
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

const useStyles = makeStyles(({ colors }) => ({
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  heroIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  vehicle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
