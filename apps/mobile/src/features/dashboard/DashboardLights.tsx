import type { DiagnosticResult } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  clearLights,
  DASHBOARD_LIGHTS,
  markNoLights,
  SERIOUS_LIGHTS,
  sortBySeriousness,
  toggleLight,
  useLights,
  type DashboardLight,
  type LightsAnswer,
} from '@/dashboard/dashboardLights';
import { AppText, Button, Card, SectionTitle } from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { radius, spacing, type StatusTone } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';

import { DashboardLightIcon } from './DashboardLightIcon';

/** Cores de painel de verdade (vermelho e âmbar), iguais no tema claro e no escuro. */
const PANEL = {
  background: '#0B1020',
  off: '#3A4258',
  red: '#FF4D4F',
  amber: '#FFB020',
  label: '#C9CEE0',
} as const;

export const lightColor = (light: DashboardLight) =>
  SERIOUS_LIGHTS.has(light) ? PANEL.red : PANEL.amber;

/** Tom do aviso: vermelha no painel = grave; amarela = atenção. Null sem luz acesa. */
export function lightsTone(answer: LightsAnswer | null): StatusTone | null {
  if (!answer || answer.lights.length === 0) return null;
  return answer.lights.some((l) => SERIOUS_LIGHTS.has(l)) ? 'serious' : 'attention';
}

/** Painel desenhado: a pessoa toca nas luzes que vê acesas com o motor ligado. */
export function DashboardLightsCard({ resultId }: { resultId: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const answer = useLights(resultId);
  const lit = new Set(answer?.lights ?? []);
  return (
    <Card testID="dashboard-lights">
      <SectionTitle icon="speedometer-outline">{copy.dashboard.title}</SectionTitle>
      <AppText color={colors.textSecondary}>{copy.dashboard.intro}</AppText>
      <View style={styles.panel}>
        {DASHBOARD_LIGHTS.map((light) => {
          const on = lit.has(light);
          const color = on ? lightColor(light) : PANEL.off;
          return (
            <Pressable
              key={light}
              onPress={() => toggleLight(resultId, light, nowMs())}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={copy.dashboard.short[light]}
              accessibilityHint={copy.dashboard.toggleHint}
              testID={`light-${light}`}
              style={({ pressed }) => [
                styles.light,
                on && { borderColor: color, boxShadow: `0 0 16px ${color}88` },
                pressed && styles.pressed,
              ]}
            >
              <DashboardLightIcon light={light} color={color} size={38} />
              <AppText
                variant="caption"
                color={on ? color : PANEL.label}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {copy.dashboard.short[light]}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {answer && answer.lights.length === 0 ? (
        <View style={styles.noneRow}>
          <Ionicons
            name="checkmark-circle-outline"
            size={20}
            color={colors.textSecondary}
            importantForAccessibility="no"
          />
          <AppText style={styles.flex}>{copy.dashboard.noneAnswered}</AppText>
          <Button
            label={copy.dashboard.change}
            variant="ghost"
            onPress={() => clearLights(resultId)}
          />
        </View>
      ) : answer ? (
        <AppText variant="bodyStrong" testID="dashboard-lit-count">
          {copy.dashboard.litCount(answer.lights.length)}
        </AppText>
      ) : (
        <Button
          label={copy.dashboard.noneButton}
          variant="secondary"
          icon="checkmark-outline"
          onPress={() => markNoLights(resultId, nowMs())}
          testID="dashboard-none"
        />
      )}
    </Card>
  );
}

/** Aviso destacado, no topo do resultado, para cada luz marcada como acesa. */
export function DashboardAlerts({ result }: { result: DiagnosticResult }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const answer = useLights(result.id);
  const tone = lightsTone(answer);
  if (!answer || !tone) return null;
  const palette = statusPalette[tone];
  const engineMismatch =
    answer.lights.includes('ENGINE') && result.mil.status === 'OK' && !result.mil.value.on;
  return (
    <Card
      testID="dashboard-alerts"
      style={{ borderColor: palette.foreground, backgroundColor: palette.background }}
    >
      <SectionTitle icon={palette.icon} color={palette.foreground}>
        {copy.dashboard.alertsTitle(answer.lights.length)}
      </SectionTitle>
      {sortBySeriousness(answer.lights).map((light) => (
        <View
          key={light}
          style={styles.alert}
          testID={`alert-${light}`}
          accessible
          accessibilityLabel={`${copy.dashboard.alerts[light].title}. ${copy.dashboard.alerts[light].body}`}
        >
          <View style={styles.alertIcon}>
            <DashboardLightIcon light={light} color={lightColor(light)} size={34} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyStrong" color={palette.foreground}>
              {copy.dashboard.alerts[light].title}
            </AppText>
            <AppText color={colors.text}>{copy.dashboard.alerts[light].body}</AppText>
            {light === 'ENGINE' && engineMismatch ? (
              <AppText color={colors.text}>{copy.dashboard.engineMismatch}</AppText>
            ) : null}
          </View>
        </View>
      ))}
      <AppText variant="caption" color={colors.textSecondary}>
        {copy.dashboard.informedByYou}
      </AppText>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  panel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: PANEL.background,
  },
  light: {
    width: '30%',
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  pressed: { opacity: 0.7 },
  noneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
  alert: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  alertIcon: {
    padding: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: PANEL.background,
  },
}));
