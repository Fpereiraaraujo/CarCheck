import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { getAlertSettings } from '@/alerts/settings';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  EmptyState,
  ListRow,
  RowList,
  Screen,
  TextField,
} from '@/design-system/components';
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
        <EmptyState icon="calendar-outline" title={d.needCar}>
          <Button label={copy.home.tiles.vehicle} onPress={() => router.navigate('/meu-carro')} />
        </EmptyState>
      </Screen>
    );

  const items = documentStatus(data[car.id], now, getAlertSettings().maintenanceDaysBefore);
  return (
    <Screen title={d.title} onBack={goBack} testID="documents-screen">
      <AppText color={colors.textSecondary}>{`${vehicleName(car)}. ${d.intro}`}</AppText>
      <RowList>
        {items.map((s) => (
          <DocumentRow
            key={`${car.id}:${s.document}:${s.dueAt ?? ''}`}
            carId={car.id}
            s={s}
            now={now}
          />
        ))}
      </RowList>
      <RemindersCard body={d.remindersBody} />
    </Screen>
  );
}

const ICONS = {
  IPVA: 'cash-outline',
  LICENSING: 'document-text-outline',
  INSURANCE: 'shield-outline',
} as const;

function DocumentRow({ carId, s, now }: { carId: string; s: DocumentStatus; now: number }) {
  const { statusPalette } = useTheme();
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(s.dueAt === null ? '' : formatDate(s.dueAt));
  const [error, setError] = useState(false);
  const warn = s.status === 'SOON' || s.status === 'OVERDUE';

  const save = (dueAt: number | null) => {
    Keyboard.dismiss();
    setDocumentDue(carId, s.document, dueAt);
    refreshRemindersNow();
  };
  const submit = () => {
    const dueAt = parseFutureDate(text, now);
    setError(dueAt === null);
    if (dueAt === null) return;
    if (dueAt === s.dueAt) setEditing(false);
    else save(dueAt);
  };

  return (
    <View testID={`document-${s.document}`}>
      <ListRow
        icon={ICONS[s.document]}
        title={d.items[s.document]}
        subtitle={
          s.dueAt !== null && s.remainingDays !== null
            ? `${m.status[s.status]} · ${
                s.remainingDays < 0
                  ? m.passedDays(-s.remainingDays)
                  : m.remainingDays(s.remainingDays)
              }`
            : d.tapToSet
        }
        subtitleColor={warn ? statusPalette[STATUS_TONE[s.status]].foreground : undefined}
        value={s.dueAt === null ? undefined : formatDate(s.dueAt)}
        strongValue
        trailing={editing ? 'chevron-up' : s.dueAt === null ? 'add' : 'chevron-down'}
        onPress={() => setEditing(!editing)}
        testID={`document-change-${s.document}`}
      />
      {editing ? (
        <View style={styles.editor}>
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
        </View>
      ) : s.dueAt !== null && s.status !== 'OK' ? (
        <View style={styles.editor}>
          <Button
            label={d.renew(formatDate(nextYear(s.dueAt, now)))}
            variant="secondary"
            onPress={() => save(nextYear(s.dueAt ?? now, now))}
            testID={`document-renew-${s.document}`}
          />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  editor: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
}));
