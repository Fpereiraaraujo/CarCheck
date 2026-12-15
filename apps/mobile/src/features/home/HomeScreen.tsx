import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  ActionTile,
  AppText,
  Button,
  Card,
  HeroCard,
  IconBadge,
  MetricTile,
  Screen,
  StatusBadge,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { Appear, Float, ScalePressable } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { assessmentBadges } from '../result/assessmentView';
import { summaryMetrics } from '../result/summaryMetrics';
import { vehicleDetails } from '../vehicle/vehicleText';

/**
 * No resumo do Início, o selo "Sem códigos de falha" repetia o bloco "Códigos: Nenhum".
 * Os outros selos (Atenção, leitura incompleta...) continuam.
 */
function homeBadges(a: Parameters<typeof assessmentBadges>[0]) {
  const badges = assessmentBadges(a);
  return a.severity === 'NO_CODES_DETECTED' ? badges.slice(1) : badges;
}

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
      <Appear index={0} style={styles.topBar}>
        <View style={styles.brand} accessibilityRole="header" accessibilityLabel="CarCheck">
          <Ionicons name="car-sport" size={26} color={colors.accent} />
          <AppText variant="title">CarCheck</AppText>
        </View>
        <StatusBadge
          tone={connected ? 'ok' : 'neutral'}
          label={
            connected
              ? copy.home.scannerConnected(connection.device.name)
              : copy.home.scannerDisconnected
          }
        />
      </Appear>

      <Appear index={1}>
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
            <Float>
              <Image
                source={require('../../../assets/images/hero-car.png')}
                style={styles.heroCar}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
                importantForAccessibility="no"
              />
            </Float>
          </View>
          <Button
            label={copy.home.checkCar}
            onPress={startCheck}
            testID="home-check"
            variant="onPrimary"
            icon={connected ? 'speedometer-outline' : 'bluetooth'}
          />
        </HeroCard>
      </Appear>

      <Appear index={2}>
        <ScalePressable
          pressedScale={0.98}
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
        </ScalePressable>
      </Appear>

      <Appear index={3}>
        <Card glow testID="home-summary">
          <AppText variant="subtitle" accessibilityRole="header">
            {lastResult ? copy.summary.title : copy.home.lastCheckTitle}
          </AppText>
          {lastResult ? (
            <>
              <View style={styles.badges}>
                {lastResult.origin !== 'REAL' ? (
                  <StatusBadge tone="simulated" label={copy.history.simulated} />
                ) : null}
                {homeBadges(lastResult.assessment).map((b) => (
                  <StatusBadge key={b.label} tone={b.tone} label={b.label} />
                ))}
              </View>
              <View style={styles.grid}>
                {summaryMetrics(lastResult).map((m) => (
                  <MetricTile
                    key={m.key}
                    icon={m.icon}
                    label={m.label}
                    value={m.value}
                    tone={m.tone}
                    testID={`summary-${m.key}`}
                  />
                ))}
              </View>
              <AppText variant="caption" color={colors.textSecondary}>
                {copy.home.lastCheckAt(formatDateTime(lastResult.finishedAt))}
              </AppText>
              <Button
                label={copy.home.seeResult}
                variant="secondary"
                icon="document-text-outline"
                onPress={() =>
                  last && router.push({ pathname: '/historico/[id]', params: { id: last.id } })
                }
              />
            </>
          ) : (
            <AppText color={colors.textSecondary}>{copy.home.lastCheckEmpty}</AppText>
          )}
        </Card>
      </Appear>

      <Appear index={4}>
        <Card>
          <View style={styles.purchaseRow}>
            <IconBadge name="pricetag-outline" />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{copy.purchase.tile}</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {copy.purchase.tileHint}
              </AppText>
            </View>
          </View>
          <Button
            label={copy.purchase.title}
            variant="secondary"
            icon="document-text-outline"
            onPress={() => router.push('/comprar')}
            testID="home-purchase"
          />
        </Card>
      </Appear>

      <Appear index={5} style={styles.grid}>
        <ActionTile
          icon="pulse"
          label={copy.home.tiles.live}
          onPress={() => router.push('/ao-vivo')}
        />
        <ActionTile
          icon="construct-outline"
          label={copy.home.tiles.maintenance}
          onPress={() => router.push('/manutencao')}
          testID="home-maintenance"
        />
        <ActionTile
          icon="wallet-outline"
          label={copy.home.tiles.expenses}
          onPress={() => router.push('/gastos')}
          testID="home-expenses"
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
      </Appear>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  purchaseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  heroCar: { width: 132, height: 88 },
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
