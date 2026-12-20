import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  ActionTile,
  AppText,
  Button,
  Card,
  MetricTile,
  Screen,
  StatusPill,
} from '@/design-system/components';
import { formatReading, formatShortWhen, nowMs } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';
import { getGarage, useVehicle } from '@/vehicle/vehicle';

import { BellButton } from '../alerts/BellButton';
import { HomeAlertsCard } from '../alerts/HomeAlertsCard';
import { AutoConnectCard } from '../autoConnect/AutoConnectCard';
import { VehicleHero } from '../garage/VehicleHero';
import { SettingsButton } from '../settings/SettingsButton';

/**
 * Início (guia visual de 17/12): o carro é o protagonista. Cabeçalho com o estado da conexão,
 * cartão do carro, última leitura, ação principal e atalhos. Valores sempre da última
 * verificação salva, com data; nunca apresentados como "ao vivo".
 */
export function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const { entries: allEntries } = useHistory();
  const vehicle = useVehicle();
  const checkCars = useCheckCars();
  // Última verificação do carro em uso (ou antiga, sem carro marcado).
  const entries = entriesForCar(allEntries, vehicle?.id ?? null, checkCars);
  const { connection } = state;
  const last = entries[0] ?? null;
  const lastResult = last?.result ?? null;
  const connected = connection.step === 'READY';
  const h = copy.home;

  // Boas-vindas e cadastro só no primeiro acesso sem carro; depois, abre no último carro usado.
  const [needsSetup] = useState(
    () => preferences().get('onboarding.done') !== '1' && getGarage().cars.length === 0,
  );

  const startCheck = () => {
    if (state.purchaseInspection) {
      router.push('/comprar');
      return;
    }
    if (connected) {
      service.runDiagnostic();
      router.push('/diagnostico');
    } else {
      router.push('/conexao');
    }
  };

  if (needsSetup) return <Redirect href="/boas-vindas" />;

  const coolant = lastResult?.readings.COOLANT_TEMP;
  const voltage = lastResult?.readings.CONTROL_MODULE_VOLTAGE;
  const reading = (r: typeof coolant) => {
    const f = r ? formatReading(r) : null;
    return f?.available ? f.text : copy.summary.unknown;
  };

  return (
    <Screen origin={state.origin} inTabs testID="home-screen">
      <Appear index={0} style={styles.topBar}>
        <AppText variant="title" accessibilityRole="header" accessibilityLabel="CarCheck">
          Car
          <AppText variant="title" color={colors.accent}>
            Check
          </AppText>
        </AppText>
        <View style={styles.topRight}>
          <StatusPill
            tone={connected ? (state.mode === 'DEMO' ? 'simulated' : 'ok') : 'neutral'}
            label={
              connected
                ? state.mode === 'DEMO'
                  ? `${h.demo}: ${connection.device.name}`
                  : h.scannerConnected(connection.device.name)
                : h.disconnected
            }
            testID="home-connection"
          />
          <BellButton />
          <SettingsButton testID="home-settings" />
        </View>
      </Appear>

      <Appear index={1}>
        <VehicleHero
          car={vehicle}
          lastResult={lastResult}
          onPress={() => router.push('/meu-carro')}
          testID="home-vehicle"
        />
      </Appear>

      {state.purchaseInspection ? (
        <Card>
          <AppText variant="bodyStrong">{copy.purchase.inspectionAlert}</AppText>
          <Button
            label={copy.purchase.endInspection}
            variant="secondary"
            onPress={() => service.disconnect()}
            testID="home-end-purchase"
          />
        </Card>
      ) : null}

      <Appear index={1}>
        <Button
          label={h.checkCar}
          onPress={startCheck}
          testID="home-check"
          icon={connected ? 'speedometer-outline' : 'bluetooth'}
        />
      </Appear>

      <Appear index={1}>
        <AutoConnectCard />
      </Appear>

      <Appear index={1}>
        <HomeAlertsCard carId={vehicle?.id ?? null} />
      </Appear>

      <Appear index={2} style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="subtitle" accessibilityRole="header">
            {h.lastReading}
          </AppText>
          {lastResult ? (
            <AppText variant="caption" color={colors.accent}>
              {formatShortWhen(lastResult.finishedAt, nowMs())}
            </AppText>
          ) : null}
        </View>
        {lastResult ? (
          <View style={styles.grid} testID="home-summary">
            <MetricTile
              icon="thermometer-outline"
              label={h.coolant}
              value={reading(coolant)}
              testID="home-coolant"
            />
            <MetricTile
              icon="flash-outline"
              label={h.voltage}
              value={reading(voltage)}
              testID="home-voltage"
            />
          </View>
        ) : (
          <AppText color={colors.textSecondary}>{h.lastCheckEmpty}</AppText>
        )}
        {lastResult ? (
          <Button
            label={h.seeResult}
            variant="ghost"
            icon="document-text-outline"
            onPress={() => router.navigate('/resultado')}
          />
        ) : null}
      </Appear>

      <Appear index={3} style={styles.section}>
        <AppText variant="subtitle" accessibilityRole="header">
          {h.shortcuts}
        </AppText>
        <View style={styles.grid}>
          <ActionTile
            icon="pricetag-outline"
            label={h.shortcutTiles.purchase}
            onPress={() => router.push('/comprar')}
            testID="home-purchase"
          />
          <ActionTile
            icon="water-outline"
            label={h.shortcutTiles.fuelup}
            onPress={() => router.push('/abastecimentos/novo')}
            testID="home-fuelup"
          />
          <ActionTile
            icon="map-outline"
            label={h.shortcutTiles.drives}
            onPress={() => router.push('/viagens')}
            testID="home-drives"
          />
          <ActionTile
            icon="time-outline"
            label={h.shortcutTiles.history}
            onPress={() => router.push('/historico')}
            testID="home-history"
          />
        </View>
      </Appear>

      <Appear index={4}>
        <Card glow>
          <AppText variant="subtitle" color={colors.accent}>
            {copy.ai.intelligence.homeTitle}
          </AppText>
          <AppText>{copy.ai.intelligence.homeHint}</AppText>
          <Button
            label={copy.ai.intelligence.analyze}
            icon="sparkles-outline"
            onPress={() => router.navigate('/ia')}
            testID="home-ai-analyze"
          />
        </Card>
      </Appear>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  section: { gap: spacing.sm },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
