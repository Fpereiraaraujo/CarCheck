import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, RowList } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, touch } from '@/design-system/tokens';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { MAX_CARS, setActiveCar, useGarage, vehicleName } from '@/vehicle/vehicle';

import { BrandMark } from './BrandMark';

/**
 * Os carros da garagem, para trocar o carro em uso com um toque. O escolhido fica salvo e é o
 * que abre da próxima vez. Com um carro só, mostra só ele e o botão de adicionar.
 */
export function CarSwitcher({ showAdd = true }: { showAdd?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const garage = useGarage();
  const c = copy.carSwitcher;
  if (!garage.cars.length) return null;
  return (
    <View style={styles.wrapper} testID="car-switcher">
      <AppText variant="section" accessibilityRole="header">
        {c.title}
      </AppText>
      <RowList inset={68}>
        {garage.cars.map((car) => {
          const active = car.id === garage.activeId;
          const name = vehicleName(car);
          return (
            <Pressable
              key={car.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={active ? `${name}. ${c.active}` : c.use(name)}
              onPress={() => {
                if (active) return;
                setActiveCar(car.id);
                refreshRemindersNow();
              }}
              testID={`car-switch-${car.id}`}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <BrandMark name={car.make || car.model} size={36} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {name}
                </AppText>
                {car.version ? (
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {car.version}
                  </AppText>
                ) : null}
              </View>
              {active ? (
                <View style={styles.badge}>
                  <Ionicons name="checkmark" size={14} color={colors.accent} />
                  <AppText variant="caption" color={colors.accent}>
                    {c.active}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </RowList>
      {showAdd && garage.cars.length < MAX_CARS ? (
        <Button
          label={c.add}
          variant="ghost"
          icon="add-circle-outline"
          onPress={() => router.push('/veiculo/novo')}
          testID="car-switch-add"
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrapper: { gap: spacing.sm },
  row: {
    minHeight: touch.buttonHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  flex: { flex: 1, gap: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
}));
