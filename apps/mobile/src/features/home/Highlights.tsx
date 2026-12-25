import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Image, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { ScalePressable } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName } from '@/design-system/tokens';
import { ReportSteps } from '@/features/purchase/ReportSteps';

const ENGINE = require('../../../assets/images/engine-xray.webp');
const h = copy.home.highlights;

/**
 * O que só este app junta, em cartões grandes logo abaixo do carro: compra de usado com laudo,
 * FIPE, IA e o Raio-X. Não são atalhos da grade: aqui cada um diz para que serve.
 */
export function Highlights() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const small = (
    key: 'fipe' | 'ai',
    icon: IconName,
    onPress: () => void,
    tint: string = colors.accent,
  ) => (
    <ScalePressable
      containerStyle={fontScale > 1.3 ? styles.full : styles.half}
      accessibilityRole="button"
      accessibilityLabel={`${h[key].title}. ${h[key].body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.small, pressed && styles.pressed]}
      testID={`home-${key}`}
    >
      <Ionicons name={icon} size={26} color={tint} importantForAccessibility="no" />
      <AppText variant="bodyStrong">{h[key].title}</AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {h[key].body}
      </AppText>
    </ScalePressable>
  );
  return (
    <View style={styles.wrap} testID="home-highlights">
      <ScalePressable
        accessibilityRole="button"
        accessibilityLabel={`${h.purchase.title} ${h.purchase.body}`}
        onPress={() => router.push('/comprar')}
        style={({ pressed }) => [styles.purchase, pressed && styles.pressed]}
        testID="home-purchase"
      >
        <View style={styles.head}>
          <View style={styles.flex}>
            <AppText variant="subtitle">{h.purchase.title}</AppText>
            <AppText color={colors.textSecondary}>{h.purchase.body}</AppText>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.accent}
            importantForAccessibility="no"
          />
        </View>
        <ReportSteps />
      </ScalePressable>
      <View style={styles.row}>
        {small('fipe', 'cash-outline', () => router.push('/fipe'))}
        {small('ai', 'sparkles-outline', () => router.navigate('/ia'), colors.telemetry)}
      </View>
      <ScalePressable
        accessibilityRole="button"
        accessibilityLabel={`${h.xray.title}. ${h.xray.body}`}
        onPress={() => router.push({ pathname: '/raio-x', params: { modo: 'explore' } })}
        style={({ pressed }) => [styles.xray, pressed && styles.pressed]}
        testID="home-xray"
      >
        <View style={styles.xrayText}>
          <AppText variant="subtitle">{h.xray.title}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {h.xray.body}
          </AppText>
        </View>
        <Image
          source={ENGINE}
          style={styles.engine}
          resizeMode="cover"
          fadeDuration={0}
          importantForAccessibility="no"
        />
      </ScalePressable>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrap: { gap: spacing.sm + 2 },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  half: { flexGrow: 1, flexBasis: '45%' },
  full: { flexGrow: 1, flexBasis: '100%' },
  pressed: { backgroundColor: colors.surfaceMuted },
  purchase: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: `${colors.accent}80`,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  small: {
    flexGrow: 1,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  xray: {
    minHeight: 116,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  xrayText: { flex: 1, gap: 4, padding: spacing.md },
  engine: { width: 170, alignSelf: 'stretch', height: '100%' },
}));
