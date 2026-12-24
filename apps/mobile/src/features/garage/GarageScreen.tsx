import { useRouter, type Href } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, NavRow, Screen, StatRow } from '@/design-system/components';
import { formatShortWhen, formatThousands, nowMs } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { makeStyles } from '@/design-system/theme';
import { spacing, type IconName } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useCarNow } from '@/vehicle/useCarNow';
import { useVehicle } from '@/vehicle/vehicle';

import { carNowText, type NowKey } from './carNowText';
import { NowTile } from './NowTile';
import { VehicleHero } from './VehicleHero';
import { SettingsButton } from '../settings/SettingsButton';
import { HeaderIcons } from '../shared/HeaderIcons';
import { CarSwitcher } from '../vehicleSetup/CarSwitcher';

/** Garagem (guia visual de 17/12): o carro, a visão rápida e tudo o que se faz com ele. */
export function GarageScreen() {
  const styles = useStyles();
  const router = useRouter();
  const vehicle = useVehicle();
  const { entries: allEntries } = useHistory();
  const checkCars = useCheckCars();
  const entries = entriesForCar(allEntries, vehicle?.id ?? null, checkCars);
  const { state } = useObd();
  const lastResult = entries[0]?.result ?? null;
  const g = copy.garageHub;
  const { fontScale } = useWindowDimensions();
  const texts = carNowText(useCarNow(vehicle), entries.length);
  // "24/12/2026, 15:10" não cabe em destaque: a hora vai para o rótulo.
  const [checkDay, checkTime] = lastResult
    ? formatShortWhen(lastResult.finishedAt, nowMs()).split(', ')
    : [];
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

      <Appear index={2} style={styles.section}>
        <AppText variant="section" accessibilityRole="header">
          {g.overview}
        </AppText>
        <StatRow
          items={[
            {
              label: vehicle?.odometerKm != null ? g.mileageByYou : g.mileage,
              value:
                vehicle?.odometerKm != null
                  ? `${formatThousands(vehicle.odometerKm)} km`
                  : g.mileageEmpty,
              testID: 'garage-mileage',
            },
            {
              label: checkTime ? g.lastCheckAt(checkTime) : g.lastCheck,
              value: checkDay ?? g.lastCheckNone,
              testID: 'garage-last-check',
            },
          ]}
        />
      </Appear>

      {GROUPS.map((group, k) => (
        <Appear key={group.title} index={3 + k} style={styles.section}>
          <AppText variant="section" accessibilityRole="header">
            {g.sections[group.title]}
          </AppText>
          <View style={styles.grid}>
            {group.items.map((item) => (
              <NowTile
                key={item.testID}
                icon={item.icon}
                label={item.label}
                now={texts[item.now]}
                full={fontScale > 1.3}
                onPress={() => router.push(item.href)}
                testID={item.testID}
              />
            ))}
          </View>
        </Appear>
      ))}

      <Appear index={5} style={styles.section}>
        <AppText variant="section" accessibilityRole="header">
          {g.sections.buy}
        </AppText>
        <NavRow
          icon="cash-outline"
          title={g.worth.title}
          subtitle={g.worth.subtitle}
          onPress={() => router.push('/fipe')}
          testID="garage-fipe"
        />
        <NavRow
          icon="pricetag-outline"
          title={g.buy.title}
          subtitle={g.buy.subtitle}
          onPress={() => router.push('/comprar')}
          testID="garage-purchase"
        />
      </Appear>
      <Appear index={6}>
        <CarSwitcher />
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

const f = copy.features.items;

/** Os cuidados do carro em blocos de 2, cada um já com o que se sabe. */
const GROUPS: readonly {
  title: 'care' | 'fuel';
  items: readonly { icon: IconName; label: string; href: Href; now: NowKey; testID: string }[];
}[] = [
  {
    title: 'care',
    items: [
      {
        icon: 'construct-outline',
        label: f.maintenance,
        href: '/manutencao',
        now: 'maintenance',
        testID: 'garage-maintenance',
      },
      {
        icon: 'wallet-outline',
        label: f.expenses,
        href: '/gastos',
        now: 'expenses',
        testID: 'garage-expenses',
      },
      {
        icon: 'battery-half-outline',
        label: f.battery,
        href: '/bateria',
        now: 'battery',
        testID: 'garage-battery',
      },
      {
        icon: 'calendar-outline',
        label: f.documents,
        href: '/documentos',
        now: 'documents',
        testID: 'garage-documents',
      },
    ],
  },
  {
    title: 'fuel',
    items: [
      {
        icon: 'water-outline',
        label: copy.garageHub.rows.fuelups.title,
        href: '/abastecimentos',
        now: 'fuelups',
        testID: 'garage-fuelups',
      },
      {
        icon: 'leaf-outline',
        label: f.consumption,
        href: '/consumo',
        now: 'consumption',
        testID: 'garage-fuel',
      },
      {
        icon: 'map-outline',
        label: f.drives,
        href: '/viagens',
        now: 'drives',
        testID: 'garage-drives',
      },
      {
        icon: 'time-outline',
        label: f.history,
        href: '/historico',
        now: 'history',
        testID: 'garage-history',
      },
    ],
  },
];

const useStyles = makeStyles(() => ({
  section: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
}));
