import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { getAlertSettings } from '@/alerts/settings';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, StatusBadge, TextField } from '@/design-system/components';
import { formatDate, nowMs, parseFutureDate } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import {
  documentStatus,
  nextYear,
  setDocumentDue,
  useDocuments,
  type DocumentStatus,
} from '@/documents/documents';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { STATUS_TONE } from '../maintenance/maintenanceText';
import { RemindersCard } from '../maintenance/RemindersCard';
import { useGoBack } from '../shared/navigation';

const d = copy.documents;
const m = copy.maintenance;

/** Vencimentos do carro ativo: IPVA, licenciamento e seguro. */
export function DocumentsScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { colors } = useTheme();
  const car = useVehicle();
  const data = useDocuments();
  const [now] = useState(nowMs);

  if (!car)
    return (
      <Screen title={d.title} onBack={goBack} testID="documents-screen">
        <Card>
          <AppText>{d.needCar}</AppText>
          <Button label={copy.home.tiles.vehicle} onPress={() => router.navigate('/meu-carro')} />
        </Card>
      </Screen>
    );

  const items = documentStatus(data[car.id], now, getAlertSettings().maintenanceDaysBefore);
  return (
    <Screen title={d.title} onBack={goBack} testID="documents-screen">
      <AppText variant="bodyStrong">{vehicleName(car)}</AppText>
      <AppText color={colors.textSecondary}>{d.intro}</AppText>
      {items.map((s) => (
        <DocumentCard
          key={`${car.id}:${s.document}:${s.dueAt ?? ''}`}
          carId={car.id}
          s={s}
          now={now}
        />
      ))}
      <RemindersCard body={d.remindersBody} />
    </Screen>
  );
}

function DocumentCard({ carId, s, now }: { carId: string; s: DocumentStatus; now: number }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(s.dueAt === null ? '' : formatDate(s.dueAt));
  const [error, setError] = useState(false);
  const open = editing || s.dueAt === null;

  const save = (dueAt: number | null) => {
    Keyboard.dismiss();
    setDocumentDue(carId, s.document, dueAt);
    refreshRemindersNow();
  };
  const submit = () => {
    const dueAt = parseFutureDate(text, now);
    setError(dueAt === null);
    if (dueAt === s.dueAt) setEditing(false);
    else if (dueAt !== null) save(dueAt);
  };

  return (
    <Card testID={`document-${s.document}`}>
      <View style={styles.head}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {d.items[s.document]}
        </AppText>
        <StatusBadge
          tone={STATUS_TONE[s.status]}
          label={s.dueAt === null ? d.notInformed : m.status[s.status]}
        />
      </View>
      {s.dueAt !== null && s.remainingDays !== null ? (
        <AppText color={colors.textSecondary}>
          {`${formatDate(s.dueAt)}, ${
            s.remainingDays < 0 ? m.passedDays(-s.remainingDays) : m.remainingDays(s.remainingDays)
          }`}
        </AppText>
      ) : null}
      {open ? (
        <>
          <TextField
            label={d.dueDate(d.items[s.document])}
            hint={m.recordDateHint}
            value={text}
            onChangeText={setText}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            testID={`document-date-${s.document}`}
          />
          {error ? (
            <AppText accessibilityRole="alert" color={statusPalette.serious.foreground}>
              {d.badDate}
            </AppText>
          ) : null}
          <Button
            label={d.save}
            variant="secondary"
            onPress={submit}
            testID={`document-save-${s.document}`}
          />
          {s.dueAt !== null ? (
            <Button
              label={d.remove}
              variant="ghost"
              onPress={() => save(null)}
              testID={`document-remove-${s.document}`}
            />
          ) : null}
        </>
      ) : (
        <>
          {s.dueAt !== null && s.status !== 'OK' ? (
            <Button
              label={d.renew(formatDate(nextYear(s.dueAt, now)))}
              icon="checkmark"
              onPress={() => save(nextYear(s.dueAt ?? now, now))}
              testID={`document-renew-${s.document}`}
            />
          ) : null}
          <Button
            label={d.change}
            variant="ghost"
            onPress={() => setEditing(true)}
            testID={`document-change-${s.document}`}
          />
        </>
      )}
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, minWidth: 140 },
}));
