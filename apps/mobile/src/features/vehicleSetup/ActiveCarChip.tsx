import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { vehicleName, type Car } from '@/vehicle/vehicle';

import { BrandMark } from './BrandMark';

/**
 * Etiqueta do carro em uso (ou do carro de uma verificação) no topo de Diagnóstico, Ao vivo e
 * Mecânico IA. Tocar abre Meu carro, onde dá para trocar de carro.
 */
export function ActiveCarChip({ car, testID }: { car: Car | null; testID?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  if (!car) return null;
  const label = copy.vehicle.forCar(vehicleName(car));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={copy.carSwitcher.manage}
      onPress={() => router.push('/meu-carro')}
      testID={testID ?? 'active-car-chip'}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      <BrandMark name={car.make || car.model} size={24} />
      <AppText variant="caption" color={colors.text} numberOfLines={1} style={styles.text}>
        {vehicleName(car)}
      </AppText>
      <Ionicons name="swap-horizontal" size={14} color={colors.accent} />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxWidth: '100%',
  },
  pressed: { opacity: 0.85 },
  text: { flexShrink: 1 },
}));
