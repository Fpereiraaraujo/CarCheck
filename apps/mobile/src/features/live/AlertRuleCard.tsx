import type { LiveRequest } from '@carcheck/obd-core';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, TextField } from '@/design-system/components';
import { formatNumber, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { DEFAULT_LAYOUT_KEY } from '@/features/live/liveLayout';
import { normalizeRule, parseLimit, setAlertRule, useAlertRules } from '@/obd/alertRules';
import { LIVE_UNITS } from '@/obd/sensorLog';
import { useVehicle } from '@/vehicle/vehicle';

const r = copy.liveAlerts.rules;

/** Limites de aviso deste sensor para o carro ativo (o Ao vivo avisa e vibra ao passar). */
export function AlertRuleCard({ sensor }: { sensor: LiveRequest }) {
  const vehicle = useVehicle();
  const carKey = vehicle?.id ?? DEFAULT_LAYOUT_KEY;
  const rule = useAlertRules(carKey)[sensor];
  const unit = LIVE_UNITS[sensor];
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const toText = (v: number | undefined) => (v === undefined ? '' : String(v).replace('.', ','));
  const [above, setAbove] = useState(toText(rule?.above));
  const [below, setBelow] = useState(toText(rule?.below));
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const u = unitLabel(unit) || '—';

  const save = () => {
    const a = parseLimit(above);
    const b = parseLimit(below);
    if (a === undefined || b === undefined) return setMessage({ text: r.invalid, error: true });
    if (a === null && b === null) return setMessage({ text: r.empty, error: true });
    const next = normalizeRule({ above: a ?? undefined, below: b ?? undefined });
    if (!next) return setMessage({ text: r.inverted, error: true });
    setAlertRule(carKey, sensor, next);
    setMessage({ text: r.saved, error: false });
  };

  const remove = () => {
    setAlertRule(carKey, sensor, null);
    setAbove('');
    setBelow('');
    setMessage({ text: r.removed, error: false });
  };

  const fmt = (v: number) => `${formatNumber(v, unit)} ${unitLabel(unit)}`.trim();
  const active = rule
    ? [
        rule.above !== undefined ? r.activeAbove(fmt(rule.above)) : null,
        rule.below !== undefined ? r.activeBelow(fmt(rule.below)) : null,
      ]
        .filter(Boolean)
        .join(' ou ')
    : null;

  return (
    <Card testID="sensor-alert-rule">
      <AppText variant="bodyStrong">{r.title}</AppText>
      <AppText color={colors.textSecondary}>{r.intro}</AppText>
      {active ? (
        <AppText variant="caption" color={colors.accent} testID="sensor-alert-active">
          {r.active(active)}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label={r.above}
            value={above}
            onChangeText={setAbove}
            keyboardType="numbers-and-punctuation"
            maxLength={8}
            testID="sensor-alert-above"
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label={r.below}
            value={below}
            onChangeText={setBelow}
            keyboardType="numbers-and-punctuation"
            maxLength={8}
            testID="sensor-alert-below"
          />
        </View>
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        {r.hint(u)}
      </AppText>
      {message ? (
        <AppText
          variant="caption"
          color={message.error ? statusPalette.serious.foreground : colors.textSecondary}
          accessibilityLiveRegion="polite"
          testID="sensor-alert-message"
        >
          {message.text}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label={r.save} onPress={save} testID="sensor-alert-save" />
        </View>
        {rule ? (
          <View style={styles.flex}>
            <Button
              label={r.remove}
              variant="secondary"
              onPress={remove}
              testID="sensor-alert-remove"
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
