import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Image, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { ScalePressable } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';

import { resourceLabel, type Resource } from '../resources/resources';
import { HOME_FEATURES, type HomeFeature } from './homeFeatures';

const ENGINE = require('../../../assets/images/engine-xray.webp');

/** Cartão largo do Raio-X, com o motor aparecendo. Leva para o modo Explorar, sem scanner. */
export function XrayCard() {
  const styles = useStyles();
  const router = useRouter();
  const x = copy.home.xray;
  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityLabel={`${x.title}. ${x.body}`}
      onPress={() => router.push({ pathname: '/raio-x', params: { modo: 'explore' } })}
      style={styles.xray}
      testID="home-xray"
    >
      <Image source={ENGINE} style={styles.engine} resizeMode="cover" fadeDuration={0} />
      <View style={styles.shade} />
      <View style={styles.xrayText}>
        <AppText variant="section" color="#FFFFFF">
          {x.title}
        </AppText>
        <AppText variant="subtitle" color="#FFFFFF">
          {x.body}
        </AppText>
        <View style={styles.go}>
          <AppText variant="bodyStrong" color="#FFB59A">
            {x.go}
          </AppText>
          <Ionicons name="arrow-forward" size={18} color="#FFB59A" />
        </View>
      </View>
    </ScalePressable>
  );
}

function FeatureCard({
  resource,
  hint,
  tint,
}: {
  resource: Resource;
  hint: string;
  tint: HomeFeature['tint'];
}) {
  // prettier-ignore
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const color = {
    accent: colors.accent,
    telemetry: colors.telemetry,
    ok: statusPalette.ok.foreground,
    attention: statusPalette.attention.foreground,
    violet: statusPalette.simulated.foreground,
  }[tint];
  const label = resourceLabel(resource);
  return (
    <ScalePressable
      containerStyle={styles.cell}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      onPress={() => (resource.tab ? router.navigate(resource.href) : router.push(resource.href))}
      style={styles.card}
      testID={`home-${resource.key}`}
    >
      <View style={[styles.icon, { backgroundColor: `${color}22`, borderColor: `${color}55` }]}>
        <Ionicons name={resource.icon} size={26} color={color} importantForAccessibility="no" />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {hint}
        </AppText>
      </View>
    </ScalePressable>
  );
}

/** As principais funções do app em cartões grandes, 2 por fileira. */
export function FeatureCards() {
  const styles = useStyles();
  return (
    <View style={styles.grid} testID="home-features">
      {HOME_FEATURES.map((f) => (
        <FeatureCard
          key={f.resource.key}
          resource={f.resource}
          hint={copy.home.featureHints[f.hint]}
          tint={f.tint}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  xray: {
    minHeight: 168,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,122,124,0.45)',
    backgroundColor: '#1B2068',
    overflow: 'hidden',
    justifyContent: 'center',
    boxShadow: '0 6px 24px rgba(255,78,99,0.22)',
  },
  engine: { position: 'absolute', right: -124, top: -16, width: 340, height: 212 },
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundImage: 'linear-gradient(90deg, #1B2068 32%, rgba(27,32,104,0.55) 52%, rgba(27,32,104,0) 68%)', // prettier-ignore
  },
  xrayText: { width: '56%', padding: spacing.md, gap: spacing.sm },
  go: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 4 },
  cell: { flexGrow: 1, flexBasis: '45%' },
  card: {
    flexGrow: 1,
    minHeight: 128,
    gap: spacing.sm + 2,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { gap: 2 },
  title: { fontSize: 17 },
}));
