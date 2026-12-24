import { partsForDtc } from '@carcheck/car-xray';
import type { DiagnosticResult } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Share, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useLights } from '@/dashboard/dashboardLights';
import { AppText, Button, Card, StatusBadge } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';

import { driveAdvice } from './driveAdvice';
import { workshopText } from './workshopText';

const r = copy.result;

/** "Posso rodar?": a resposta em uma linha e o porquê. */
export function DriveAdviceCard({ result }: { result: DiagnosticResult }) {
  const { statusPalette } = useTheme();
  const styles = useStyles();
  const advice = driveAdvice(result, useLights(result.id));
  const p = statusPalette[advice.tone];
  return (
    <View
      style={[styles.advice, { backgroundColor: p.background, borderColor: `${p.foreground}66` }]}
      testID={`drive-advice-${advice.answer}`}
    >
      <Ionicons
        name={advice.answer === 'STOP' ? 'hand-left' : 'car-sport'}
        size={28}
        color={p.foreground}
        importantForAccessibility="no"
      />
      <View style={styles.flex}>
        <AppText variant="caption">{r.drive.title}</AppText>
        <AppText variant="subtitle" color={p.foreground}>
          {r.drive.answers[advice.answer]}
        </AppText>
        {advice.reasons.map((reason) => (
          <AppText key={reason}>{reason}</AppText>
        ))}
      </View>
    </View>
  );
}

/** Uma falha inteira à vista: o que é, o que costuma causar e onde fica no carro. */
export function FaultCard({
  dtc,
  isNew,
  onOpen,
  onXray,
}: {
  dtc: DiagnosticResult['dtcs'][number];
  isNew: boolean;
  onOpen: () => void;
  onXray?: (() => void) | undefined;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const action = fontScale > 1.3 ? styles.full : styles.action;
  const known = copy.fault.explain(dtc.code);
  const tone = dtc.states.every((s) => s === 'PENDING') ? 'info' : 'attention';
  const p = statusPalette[tone];
  return (
    <Card testID={`dtc-${dtc.code}`}>
      <View style={styles.head}>
        <View style={[styles.code, { backgroundColor: p.background }]}>
          <AppText
            variant="bodyStrong"
            color={p.foreground}
            accessibilityLabel={r.faultCode(dtc.code)}
          >
            {dtc.code}
          </AppText>
        </View>
        <View style={styles.badges}>
          {isNew ? <StatusBadge tone="info" label={copy.compare.newCode} /> : null}
          {dtc.states.map((st) => (
            <StatusBadge
              key={st}
              tone={st === 'PENDING' ? 'info' : 'attention'}
              label={copy.dtcStates[st].label}
            />
          ))}
        </View>
      </View>
      <AppText variant="subtitle">{known?.title ?? r.faultCode(dtc.code)}</AppText>
      <AppText color={colors.textSecondary}>
        {known?.explanation ??
          (copy.fault.isManufacturerSpecific(dtc.code)
            ? copy.fault.manufacturerSpecific
            : copy.fault.noCatalog)}
      </AppText>
      {known ? (
        <View style={styles.causes}>
          <AppText variant="label" color={colors.accent}>
            {r.commonCauses}
          </AppText>
          {known.causes.slice(0, 3).map((cause) => (
            <View key={cause} style={styles.cause}>
              <View style={[styles.dot, { backgroundColor: colors.accent }]} />
              <AppText style={styles.flex}>{cause}</AppText>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <View style={action}>
          <Button
            label={r.seeDetails}
            variant="secondary"
            accessibilityHint={r.faultCode(dtc.code)}
            onPress={onOpen}
          />
        </View>
        {onXray && partsForDtc(dtc.code).length > 0 ? (
          <View style={action}>
            <Button
              label={r.seeInCar}
              icon="cube-outline"
              variant="secondary"
              accessibilityHint={r.faultCode(dtc.code)}
              onPress={onXray}
              testID={`result-xray-${dtc.code}`}
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

/** Pedido pronto para a oficina, para ler em voz alta ou mandar. */
export function WorkshopCard({
  result,
  codes,
}: {
  result: DiagnosticResult;
  codes?: readonly string[];
}) {
  const styles = useStyles();
  const text = workshopText(result, codes);
  if (!text) return null;
  return (
    <Card testID="workshop">
      <AppText variant="subtitle" accessibilityRole="header">
        {r.workshop.title}
      </AppText>
      <View style={styles.quote}>
        <AppText selectable>{text}</AppText>
      </View>
      <Button
        label={r.workshop.share}
        icon="share-social-outline"
        variant="secondary"
        onPress={() => void Share.share({ message: text })}
        testID="workshop-share"
      />
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1, gap: 2 },
  advice: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  code: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  causes: { gap: 6, marginTop: spacing.xs },
  cause: { flexDirection: 'row', gap: spacing.sm + 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  full: { flexGrow: 1, flexBasis: '100%' },
  action: { flexGrow: 1, flexBasis: '45%' },
  quote: { padding: spacing.md, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
}));
