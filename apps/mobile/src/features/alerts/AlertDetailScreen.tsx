import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { DEMO_CAR, NO_CAR } from '@/alerts/runtime';
import { archiveAlert, markAlertUnread, markAlertsRead, useAlert } from '@/alerts/store';
import { explainDtc } from '@/copy/dtcCatalog';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  ListRow,
  RowList,
  Screen,
  StatusPill,
} from '@/design-system/components';
import { formatShortWhen, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { partsForAlert } from '@/features/xray/model';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { alertIcon, alertTone, alertValue, SEVERITY_TONE } from './alertVisual';

const a = copy.alerts;
const d = a.detail;

/** Detalhe de um alerta: o dado que o sustenta, quando foi lido, limitações e ações. */
export function AlertDetailScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id: string }>();
  const alert = useAlert(id);
  const garage = useGarage();
  const [now] = useState(nowMs);

  // Abrir marca como lida (uma vez); não muda a situação (ativo/encerrado), que vem das leituras.
  const marked = useRef(false);
  const alertId = alert?.id;
  useEffect(() => {
    if (!alertId || marked.current) return;
    marked.current = true;
    markAlertsRead([alertId], nowMs());
  }, [alertId]);

  if (!alert)
    return (
      <Screen title={d.title} onBack={goBack} testID="alert-detail">
        <Card>
          <AppText>{d.notFound}</AppText>
        </Card>
      </Screen>
    );

  const car =
    alert.carId === DEMO_CAR
      ? a.demoCar
      : (() => {
          const c = garage.cars.find((x) => x.id === alert.carId);
          return c ? vehicleName(c) : a.noCar;
        })();
  const causes = alert.code ? (explainDtc(alert.code)?.causes ?? []) : [];
  // Encerrado fica neutro: a cor forte é só do que continua aberto.
  const palette = statusPalette[alertTone(alert)];
  const reading = alertValue(alert);
  const region = partsForAlert(alert)[0];
  // O Raio-X mostra o carro em uso: aviso de outro carro não abre nele.
  const sameCar = alert.carId === DEMO_CAR || alert.carId === (garage.activeId ?? NO_CAR);

  // A IA só analisa leitura real do carro em uso; fora disso a opção nem aparece.
  const canAsk =
    alert.category !== 'maintenance' &&
    alert.category !== 'connection' &&
    alert.origin === 'REAL' &&
    alert.carId === garage.activeId;
  return (
    <Screen title={d.title} onBack={goBack} origin={alert.origin} testID="alert-detail">
      <View
        style={[
          styles.hero,
          { backgroundColor: palette.background, borderColor: `${palette.foreground}66` },
        ]}
      >
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: palette.foreground }]}>
            <Ionicons
              name={alertIcon(alert)}
              size={28}
              color={palette.background}
              importantForAccessibility="no"
            />
          </View>
          <View style={styles.pills}>
            <StatusPill
              tone={SEVERITY_TONE[alert.severity]}
              label={a.severity[alert.severity]}
              testID="alert-severity"
            />
            {alert.status !== 'active' ? (
              <StatusPill tone="neutral" label={a.status[alert.status]} testID="alert-status" />
            ) : null}
          </View>
        </View>
        <AppText variant="display" accessibilityRole="header">
          {alert.title}
        </AppText>
        {reading ? (
          <View accessible accessibilityLabel={`${reading.value} ${reading.unit}`}>
            <AppText variant="hero" color={palette.foreground} testID="alert-value">
              {reading.value}
              <AppText variant="subtitle" color={colors.textSecondary}>
                {` ${reading.unit}`}
              </AppText>
            </AppText>
          </View>
        ) : null}
        <AppText>{alert.body}</AppText>
      </View>

      {alert.route ? (
        <Button
          label={d.openTarget[alert.route.split('/')[1] ?? ''] ?? d.open}
          icon="arrow-forward"
          onPress={() => router.push(alert.route as never)}
          testID="alert-open"
        />
      ) : null}

      {(region && sameCar) || canAsk ? (
        <RowList>
          {region && sameCar ? (
            <ListRow
              icon="cube-outline"
              iconColor={colors.accent}
              title={copy.xray.seeInCar}
              onPress={() => router.push({ pathname: '/raio-x', params: { peca: region } })}
              testID="alert-xray"
            />
          ) : null}
          {canAsk ? (
            <ListRow
              icon="sparkles-outline"
              iconColor={colors.accent}
              title={d.ai}
              onPress={() =>
                router.navigate({ pathname: '/ia', params: { foco: `alert:${alert.id}` } })
              }
              testID="alert-ai"
            />
          ) : null}
        </RowList>
      ) : null}

      {causes.length ? (
        <Card>
          <AppText variant="bodyStrong" accessibilityRole="header">
            {d.causes}
          </AppText>
          <BulletList items={causes} />
        </Card>
      ) : null}

      {alert.note ? (
        <Card testID="alert-note">
          <AppText variant="bodyStrong" accessibilityRole="header">
            {d.limitations}
          </AppText>
          <AppText color={colors.textSecondary}>{alert.note}</AppText>
        </Card>
      ) : null}

      <Card>
        <AppText variant="bodyStrong" accessibilityRole="header">
          {d.facts}
        </AppText>
        <Row label={d.car} value={car} />
        <Row label={d.status} value={a.status[alert.status]} />
        <Row
          label={d.source}
          value={alert.origin === 'REAL' ? a.source[alert.source] : a.simulated}
        />
        <Row label={d.observedLabel} value={formatShortWhen(alert.observedAt, now)} />
        <Row label={d.createdLabel} value={formatShortWhen(alert.createdAt, now)} />
        {alert.resolvedAt !== undefined ? (
          <Row label={d.resolvedLabel} value={formatShortWhen(alert.resolvedAt, now)} />
        ) : null}
        {alert.occurrences > 1 ? (
          <Row label={d.occurrencesLabel} value={d.occurrences(alert.occurrences)} />
        ) : null}
        <AppText variant="caption" color={colors.textSecondary}>
          {d.readNotResolved}
        </AppText>
      </Card>

      <RowList>
        <ListRow
          icon="archive-outline"
          title={alert.archivedAt !== undefined ? d.unarchive : d.archive}
          trailing={null}
          onPress={() => {
            archiveAlert(alert.id, alert.archivedAt === undefined, nowMs());
            if (alert.archivedAt === undefined) goBack();
          }}
          testID="alert-archive"
        />
        <ListRow
          icon="mail-unread-outline"
          title={d.markUnread}
          trailing={null}
          onPress={() => {
            markAlertUnread(alert.id);
            goBack();
          }}
        />
      </RowList>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  hero: { gap: spacing.sm + 4, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pills: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
  value: { flexShrink: 1, textAlign: 'right' },
}));
