import type { DiagnosticResult } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, StatusPill } from '@/design-system/components';
import { formatShortWhen, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type StatusTone } from '@/design-system/tokens';
import type { Car } from '@/vehicle/vehicle';

import { vehicleDetails } from '../vehicle/vehicleText';
import { BrandMark } from '../vehicleSetup/BrandMark';

const CAR = require('../../../assets/images/car-solid.webp');

/**
 * Estado da última verificação em uma etiqueta curta. Leitura incompleta vem antes de "sem
 * códigos": nunca mostra verde para uma verificação que não terminou.
 */
export function lastCheckPill(result: DiagnosticResult | null): {
  tone: StatusTone;
  label: string;
} {
  const h = copy.vehicleHero;
  if (!result) return { tone: 'neutral', label: h.noCheck };
  if (result.origin !== 'REAL') return { tone: 'simulated', label: h.simulated };
  const { assessment, dtcs } = result;
  if (dtcs.length > 0) return { tone: 'attention', label: h.codes(dtcs.length) };
  if (assessment.completeness !== 'COMPLETE' || assessment.execution !== 'COMPLETED')
    return { tone: 'attention', label: h.partial };
  if (assessment.severity === 'NO_CODES_DETECTED') return { tone: 'ok', label: h.noCodes };
  return { tone: 'neutral', label: h.partial };
}

/** Cartão do carro: nome, ficha, desenho e o estado da última verificação. */
export function VehicleHero({
  car,
  lastResult,
  onPress,
  testID,
}: {
  car: Car | null;
  lastResult: DiagnosticResult | null;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const h = copy.vehicleHero;
  const name = car ? [car.make, car.model].filter(Boolean).join(' ') : null;
  const details = car
    ? [car.year ? String(car.year) : '', car.version ?? '', vehicleDetails(car)]
        .filter(Boolean)
        .join(' · ')
    : h.emptyHint;
  const pill = lastCheckPill(lastResult);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ? h.open(name) : h.empty}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.head}>
        {car ? <BrandMark name={car.make || car.model} size={40} /> : null}
        <View style={styles.flex}>
          <AppText variant="label" color={colors.textSecondary} style={styles.upper}>
            {h.label}
          </AppText>
          <AppText variant="title" numberOfLines={1}>
            {name ?? h.empty}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {details}
          </AppText>
        </View>
        <Ionicons
          name="chevron-forward"
          size={22}
          color={colors.textSecondary}
          importantForAccessibility="no"
        />
      </View>
      <View style={styles.car}>
        {/* O mesmo carro do Início e do Raio-X: genérico, não é o modelo cadastrado. */}
        <Image
          source={CAR}
          style={styles.image}
          resizeMode="contain"
          fadeDuration={0}
          importantForAccessibility="no"
        />
      </View>
      <View style={styles.foot}>
        <StatusPill tone={pill.tone} label={pill.label} testID="vehicle-hero-status" />
        {lastResult ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {formatShortWhen(lastResult.finishedAt, nowMs())}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
  upper: { textTransform: 'uppercase', letterSpacing: 0.6 },
  car: { alignItems: 'center' },
  image: { width: 260, height: 166 },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
}));
