import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { DEMO_CAR, NO_CAR } from '@/alerts/runtime';
import { archiveAlert, markAlertUnread, markAlertsRead, useAlert } from '@/alerts/store';
import { explainDtc } from '@/copy/dtcCatalog';
import { copy } from '@/copy/pt-BR';
import { AppText, BulletList, Button, Card, Screen, StatusPill } from '@/design-system/components';
import { formatDateTime, nowMs, unitLabel, formatNumber } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { partsForAlert } from '@/features/xray/model';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { SEVERITY_TONE } from './alertVisual';

const a = copy.alerts;
const d = a.detail;

/** Detalhe de um alerta: o dado que o sustenta, quando foi lido, limitações e ações. */
export function AlertDetailScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id: string }>();
  const alert = useAlert(id);
  const garage = useGarage();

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
  const tone = SEVERITY_TONE[alert.severity];
  const region = partsForAlert(alert)[0];
  // O Raio-X mostra o carro em uso: aviso de outro carro não abre nele.
  const sameCar = alert.carId === DEMO_CAR || alert.carId === (garage.activeId ?? NO_CAR);

  return (
    <Screen title={d.title} onBack={goBack} origin={alert.origin} testID="alert-detail">
      <View style={styles.head}>
        <StatusPill tone={tone} label={a.severity[alert.severity]} testID="alert-severity" />
        {alert.status !== 'active' ? (
          <StatusPill tone="neutral" label={a.status[alert.status]} testID="alert-status" />
        ) : null}
      </View>
      <AppText variant="title" accessibilityRole="header">
        {alert.code ?? alert.title}
      </AppText>
      {alert.code ? <AppText variant="subtitle">{alert.title}</AppText> : null}
      {alert.value !== undefined && alert.unit && alert.unit !== 'km' ? (
        <View
          accessible
          accessibilityLabel={`${formatNumber(alert.value, alert.unit)} ${unitLabel(alert.unit)}`}
        >
          <AppText variant="hero" testID="alert-value">
            {formatNumber(alert.value, alert.unit)}
            <AppText variant="subtitle" color={colors.textSecondary}>
              {` ${unitLabel(alert.unit)}`}
            </AppText>
          </AppText>
        </View>
      ) : null}
      <AppText>{alert.body}</AppText>

      <Card>
        <Row label={d.car} value={car} />
        <Row label={d.status} value={a.status[alert.status]} />
        <Row
          label={d.source}
          value={alert.origin === 'REAL' ? a.source[alert.source] : a.simulated}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {d.observedAt(formatDateTime(alert.observedAt))}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {d.createdAt(formatDateTime(alert.createdAt))}
        </AppText>
        {alert.resolvedAt !== undefined ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {d.resolvedAt(formatDateTime(alert.resolvedAt))}
          </AppText>
        ) : null}
        {alert.occurrences > 1 ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {d.occurrences(alert.occurrences)}
          </AppText>
        ) : null}
        <AppText variant="caption" color={colors.textSecondary}>
          {d.readNotResolved}
        </AppText>
      </Card>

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

      {alert.route ? (
        <Button
          label={d.open}
          icon="arrow-forward"
          onPress={() => router.push(alert.route as never)}
          testID="alert-open"
        />
      ) : null}
      {region && sameCar ? (
        <Button
          label={copy.xray.seeInCar}
          icon="cube-outline"
          variant="secondary"
          onPress={() => router.push({ pathname: '/raio-x', params: { peca: region } })}
          testID="alert-xray"
        />
      ) : null}
      {alert.category !== 'maintenance' && alert.category !== 'connection' ? (
        <Card>
          <Button
            label={d.ai}
            variant="secondary"
            icon="sparkles-outline"
            disabled={alert.origin !== 'REAL' || alert.carId !== garage.activeId}
            onPress={() =>
              router.navigate({
                pathname: '/ia',
                params: {
                  foco: `alert:${alert.id}`,
                },
              })
            }
          />
        </Card>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={alert.archivedAt !== undefined ? d.unarchive : d.archive}
          variant="ghost"
          icon="archive-outline"
          onPress={() => {
            archiveAlert(alert.id, alert.archivedAt === undefined, nowMs());
            if (alert.archivedAt === undefined) goBack();
          }}
          testID="alert-archive"
        />
        <Button
          label={d.markUnread}
          variant="ghost"
          icon="mail-unread-outline"
          onPress={() => {
            markAlertUnread(alert.id);
            goBack();
          }}
        />
      </View>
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
  head: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
  value: { flexShrink: 1, textAlign: 'right' },
  actions: { gap: spacing.xs },
}));
