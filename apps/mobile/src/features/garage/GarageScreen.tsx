import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, MetricTile, NavRow, Screen } from '@/design-system/components';
import { formatShortWhen, formatThousands, nowMs } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useVehicle } from '@/vehicle/vehicle';

import { lastCheckPill, VehicleHero } from './VehicleHero';
import { CarSwitcher } from '../vehicleSetup/CarSwitcher';

/** Garagem (guia visual de 17/12): o carro, a visão rápida e tudo o que se faz com ele. */
export function GarageScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const vehicle = useVehicle();
  const { entries: allEntries } = useHistory();
  const checkCars = useCheckCars();
  const entries = entriesForCar(allEntries, vehicle?.id ?? null, checkCars);
  const { state } = useObd();
  const lastResult = entries[0]?.result ?? null;
  const g = copy.garageHub;
  const pill = lastCheckPill(lastResult);
  return (
    <Screen title={g.title} origin={state.origin} inTabs testID="garage-screen">
      <AppText color={colors.textSecondary}>{g.subtitle}</AppText>
      <Appear index={0}>
        <VehicleHero
          car={vehicle}
          lastResult={lastResult}
          onPress={() => router.push('/meu-carro')}
          testID="garage-vehicle"
        />
      </Appear>

      <Appear index={1}>
        <CarSwitcher />
      </Appear>

      <Appear index={2} style={styles.section}>
        <AppText variant="subtitle" accessibilityRole="header">
          {g.overview}
        </AppText>
        <View style={styles.grid}>
          <MetricTile
            icon="speedometer-outline"
            label={g.mileage}
            value={
              vehicle?.odometerKm != null
                ? `${formatThousands(vehicle.odometerKm)} km`
                : g.mileageEmpty
            }
            testID="garage-mileage"
          />
          <MetricTile
            icon="pulse-outline"
            label={g.lastCheck}
            value={lastResult ? formatShortWhen(lastResult.finishedAt, nowMs()) : g.lastCheckNone}
            tone={lastResult ? pill.tone : 'neutral'}
            testID="garage-last-check"
          />
        </View>
        {vehicle?.odometerKm != null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {g.mileageSource}
          </AppText>
        ) : null}
      </Appear>

      <Appear index={3} style={styles.section}>
        <AppText variant="subtitle" accessibilityRole="header">
          {g.manage}
        </AppText>
        <NavRow
          icon="time-outline"
          title={g.rows.history.title}
          subtitle={g.rows.history.subtitle}
          onPress={() => router.push('/historico')}
          testID="garage-history"
        />
        <NavRow
          icon="recording-outline"
          title={g.rows.recordings.title}
          subtitle={g.rows.recordings.subtitle}
          onPress={() => router.push('/sessoes')}
          testID="garage-recordings"
        />
        <NavRow
          icon="construct-outline"
          title={g.rows.maintenance.title}
          subtitle={g.rows.maintenance.subtitle}
          onPress={() => router.push('/manutencao')}
          testID="garage-maintenance"
        />
        <NavRow
          icon="wallet-outline"
          title={g.rows.expenses.title}
          subtitle={g.rows.expenses.subtitle}
          onPress={() => router.push('/gastos')}
          testID="garage-expenses"
        />
        <NavRow
          icon="battery-half-outline"
          title={g.rows.battery.title}
          subtitle={g.rows.battery.subtitle}
          onPress={() => router.push('/bateria')}
          testID="garage-battery"
        />
        <NavRow
          icon="speedometer-outline"
          title={g.rows.fuel.title}
          subtitle={g.rows.fuel.subtitle}
          onPress={() => router.push('/consumo')}
          testID="garage-fuel"
        />
        <NavRow
          icon="water-outline"
          title={g.rows.fuelups.title}
          subtitle={g.rows.fuelups.subtitle}
          onPress={() => router.push('/abastecimentos')}
          testID="garage-fuelups"
        />
        <NavRow
          icon="map-outline"
          title={g.rows.drives.title}
          subtitle={g.rows.drives.subtitle}
          onPress={() => router.push('/viagens')}
          testID="garage-drives"
        />
        <NavRow
          icon="stopwatch-outline"
          title={g.rows.performance.title}
          subtitle={g.rows.performance.subtitle}
          onPress={() => router.push('/desempenho')}
          testID="garage-performance"
        />
        <NavRow
          icon="bluetooth"
          title={g.rows.autoConnect.title}
          subtitle={g.rows.autoConnect.subtitle}
          onPress={() => router.push('/conectar-sozinho')}
          testID="garage-auto-connect"
        />
        <NavRow
          icon="pricetag-outline"
          title={g.rows.purchase.title}
          subtitle={g.rows.purchase.subtitle}
          onPress={() => router.push('/comprar')}
          testID="garage-purchase"
        />
        <NavRow
          icon="create-outline"
          title={g.rows.vehicle.title}
          subtitle={g.rows.vehicle.subtitle}
          onPress={() => router.push('/meu-carro')}
          testID="garage-edit"
        />
        <NavRow
          icon="help-buoy-outline"
          title={g.rows.help.title}
          subtitle={g.rows.help.subtitle}
          onPress={() => router.push('/ajuda')}
          testID="garage-help"
        />
      </Appear>
      {!vehicle ? (
        <Button
          label={copy.vehicle.add}
          icon="add"
          onPress={() => router.push('/veiculo/novo')}
          testID="garage-add-first"
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  section: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
