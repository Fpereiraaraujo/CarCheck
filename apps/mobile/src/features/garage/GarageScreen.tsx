import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { ActionTile, AppText, Button, MetricTile, Screen } from '@/design-system/components';
import { formatShortWhen, formatThousands, nowMs } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, type IconName } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useVehicle } from '@/vehicle/vehicle';

import { lastCheckPill, VehicleHero } from './VehicleHero';
import { SettingsButton } from '../settings/SettingsButton';
import { HeaderIcons } from '../shared/HeaderIcons';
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
    <Screen
      title={copy.tabs.garage}
      origin={state.origin}
      inTabs
      testID="garage-screen"
      headerLeft={<HeaderIcons testID="garage-header-ai" />}
      headerRight={<SettingsButton testID="garage-settings" />}
    >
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
        <AppText variant="section" accessibilityRole="header">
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

      {GROUPS.map((group, k) => (
        <Appear key={group.title} index={3 + k} style={styles.section}>
          <AppText variant="section" accessibilityRole="header">
            {g.sections[group.title]}
          </AppText>
          <View style={styles.grid}>
            {group.items.map((item) => (
              <ActionTile
                key={item.testID}
                icon={item.icon}
                label={item.label}
                onPress={() => router.push(item.href)}
                testID={item.testID}
              />
            ))}
            {Array.from({ length: (3 - (group.items.length % 3)) % 3 }, (_, n) => (
              <View key={`pad${n}`} style={styles.pad} />
            ))}
          </View>
        </Appear>
      ))}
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

const f = copy.features.items;

/** Atalhos do Meu carro em blocos de 3 (estilo de 21/12, menos texto que a lista antiga). */
const GROUPS: readonly {
  title: 'care' | 'fuel' | 'buy';
  items: readonly { icon: IconName; label: string; href: Href; testID: string }[];
}[] = [
  {
    title: 'care',
    items: [
      {
        icon: 'create-outline',
        label: copy.garageHub.tiles.vehicle,
        href: '/meu-carro',
        testID: 'garage-edit',
      },
      {
        icon: 'construct-outline',
        label: f.maintenance,
        href: '/manutencao',
        testID: 'garage-maintenance',
      },
      { icon: 'wallet-outline', label: f.expenses, href: '/gastos', testID: 'garage-expenses' },
      {
        icon: 'battery-half-outline',
        label: f.battery,
        href: '/bateria',
        testID: 'garage-battery',
      },
      {
        icon: 'calendar-outline',
        label: f.documents,
        href: '/documentos',
        testID: 'garage-documents',
      },
      { icon: 'time-outline', label: f.history, href: '/historico', testID: 'garage-history' },
    ],
  },
  {
    title: 'fuel',
    items: [
      { icon: 'water-outline', label: f.fuelup, href: '/abastecimentos', testID: 'garage-fuelups' },
      { icon: 'leaf-outline', label: f.consumption, href: '/consumo', testID: 'garage-fuel' },
      { icon: 'map-outline', label: f.drives, href: '/viagens', testID: 'garage-drives' },
    ],
  },
  {
    title: 'buy',
    items: [
      { icon: 'pricetag-outline', label: f.purchase, href: '/comprar', testID: 'garage-purchase' },
    ],
  },
];

const useStyles = makeStyles(() => ({
  section: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  pad: { flexGrow: 1, flexBasis: '30%' },
}));
