import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  Meter,
  Screen,
  StatusBadge,
  TextField,
} from '@/design-system/components';
import { formatDate, formatThousands, nowMs, parseDate, parseKm } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { addExpense, parseMoney, useExpenses } from '@/expenses/expenses';
import {
  getMaintenance,
  intervalOf,
  isHidden,
  itemStatus,
  MAINTENANCE_ITEMS,
  MAX_INTERVAL_KM,
  MAX_INTERVAL_MONTHS,
  recordService,
  removeService,
  setItemHidden,
  setItemInterval,
  useMaintenance,
  type Interval,
  type MaintenanceItemId,
} from '@/maintenance/maintenance';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { forecastByUsage, kmPerDay } from '@/maintenance/usage';
import { bumpOdometer, getGarage, useVehicle, type Car } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { useOdometerCheck } from '../shared/useOdometerCheck';
import { usedFraction } from './maintenanceIcons';
import {
  intervalText,
  newRecordId,
  remainingText,
  STATUS_TONE,
  statusLines,
} from './maintenanceText';

const m = copy.maintenance;

const isItem = (v: unknown): v is MaintenanceItemId =>
  MAINTENANCE_ITEMS.includes(v as MaintenanceItemId);

/** "" → null; inteiro entre 1 e max → número; resto → 'INVALID'. */
export function parseIntervalPart(text: string, max: number): number | null | 'INVALID' {
  const t = text.replace(/\./g, '').trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return 'INVALID';
  const n = Number(t);
  return n >= 1 && n <= max ? n : 'INVALID';
}

export interface RecordDraft {
  date: string;
  km: string;
  cost: string;
  note: string;
}

export type RecordInput =
  { at: number; km: number | null; costCents: number | null; note: string } | { error: string };

export function validateRecord(d: RecordDraft, now: number): RecordInput {
  const at = parseDate(d.date, now);
  if (at === null) return { error: m.badDate };
  const km = parseKm(d.km);
  if (km === 'INVALID') return { error: copy.expenses.badKm };
  const costCents = d.cost.trim() ? parseMoney(d.cost) : null;
  if (d.cost.trim() && costCents === null) return { error: m.badCost };
  return { at, km, costCents, note: d.note.trim().slice(0, 200) };
}

/** Detalhe de um item: situação, intervalo ajustável, registrar troca e histórico. */
export function MaintenanceItemScreen() {
  const { item } = useLocalSearchParams<{ item: string }>();
  const goBack = useGoBack();
  const car = useVehicle();
  if (!car || !isItem(item))
    return (
      <Screen title={m.title} onBack={goBack} testID="maintenance-item-screen">
        <Card>
          <AppText>{m.needCar}</AppText>
        </Card>
      </Screen>
    );
  return <ItemDetail key={`${car.id}-${item}`} car={car} item={item} />;
}

function ItemDetail({ car, item }: { car: Car; item: MaintenanceItemId }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const data = useMaintenance();
  const expenses = useExpenses();
  const [now] = useState(nowMs);
  const carData = data.cars[car.id];
  const status = itemStatus(carData, item, car.odometerKm, now);
  const current = intervalOf(carData, item);

  const [kmText, setKmText] = useState(current.km !== null ? String(current.km) : '');
  const [monthsText, setMonthsText] = useState(
    current.months !== null ? String(current.months) : '',
  );
  const [intervalError, setIntervalError] = useState<string | null>(null);
  const [record, setRecord] = useState<RecordDraft>({
    date: formatDate(now),
    km: '',
    cost: '',
    note: '',
  });
  const [recordError, setRecordError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const odometer = useOdometerCheck(car.id);

  const logs = data.logs.filter((l) => l.carId === car.id && l.items.includes(item));

  const saveInterval = () => {
    const km = parseIntervalPart(kmText, MAX_INTERVAL_KM);
    const months = parseIntervalPart(monthsText, MAX_INTERVAL_MONTHS);
    if (km === 'INVALID' || months === 'INVALID' || (km === null && months === null)) {
      setIntervalError(m.badInterval);
      return;
    }
    setIntervalError(null);
    Keyboard.dismiss();
    const interval: Interval = { km, months };
    setItemInterval(car.id, item, interval);
    refreshRemindersNow();
  };

  const resetInterval = () => {
    setItemInterval(car.id, item, { km: null, months: null });
    const generic = intervalOf(undefined, item);
    setKmText(generic.km !== null ? String(generic.km) : '');
    setMonthsText(generic.months !== null ? String(generic.months) : '');
    setIntervalError(null);
    refreshRemindersNow();
  };

  const save = () => {
    const at = nowMs();
    const out = validateRecord(record, at);
    if ('error' in out) {
      odometer.clear();
      setRecordError(out.error);
      return;
    }
    setRecordError(null);
    if (!odometer.confirm(out.km, out.at)) return;
    Keyboard.dismiss();
    const id = newRecordId(at);
    recordService({ id, carId: car.id, items: [item], at: out.at, km: out.km, note: out.note });
    if (out.costCents !== null)
      addExpense({
        id: `${id}-e`,
        carId: car.id,
        at: out.at,
        category: 'MAINTENANCE',
        amountCents: out.costCents,
        km: out.km,
        liters: null,
        fullTank: false,
        note: [m.items[item].name, out.note].filter(Boolean).join(' · '),
      });
    bumpOdometer(car.id, out.km, out.at);
    refreshRemindersNow();
    setRecord({ date: formatDate(at), km: '', cost: '', note: '' });
    // A situação fica no topo, fora da tela depois de rolar: repete aqui embaixo.
    const after = itemStatus(
      getMaintenance().cars[car.id],
      item,
      getGarage().cars.find((c) => c.id === car.id)?.odometerKm ?? car.odometerKm,
      at,
    );
    setNotice(m.recordedStatus(m.status[after.status]));
  };

  const rate = kmPerDay(car, expenses, data.logs, now);
  const lines = statusLines(status, forecastByUsage(status, car.odometerAt, rate, now), now);
  const used = usedFraction(status);
  const remaining = remainingText(status);
  const hidden = isHidden(carData, item);
  const toggleHidden = () => {
    setItemHidden(car.id, item, !hidden);
    refreshRemindersNow();
  };
  return (
    <Screen title={m.items[item].name} onBack={goBack} testID="maintenance-item-screen">
      {hidden ? (
        <Card>
          <AppText testID="maintenance-hidden-notice">{m.hiddenNotice}</AppText>
          <Button
            label={m.unhide}
            variant="secondary"
            onPress={toggleHidden}
            testID="maintenance-unhide"
          />
        </Card>
      ) : null}
      <View style={styles.status} testID="maintenance-item-status">
        <StatusBadge tone={STATUS_TONE[status.status]} label={m.status[status.status]} />
        {remaining ? <AppText style={styles.remaining}>{remaining}</AppText> : null}
        {used !== null ? (
          <Meter fraction={used} color={statusPalette[STATUS_TONE[status.status]].foreground} />
        ) : null}
        {lines
          .filter((l) => l !== remaining)
          .map((l, i) => (
            <AppText key={i} color={colors.textSecondary}>
              {l}
            </AppText>
          ))}
      </View>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {m.recordTitle}
        </AppText>
        <TextField
          label={m.recordDate}
          hint={m.recordDateHint}
          value={record.date}
          onChangeText={(date) => setRecord((r) => ({ ...r, date }))}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          testID="record-date"
        />
        <TextField
          label={m.recordKm}
          {...(car.odometerKm !== null
            ? {
                hint: copy.garage.odometerAt(
                  formatThousands(car.odometerKm),
                  formatDate(car.odometerAt ?? now),
                ),
              }
            : {})}
          value={record.km}
          onChangeText={(km) => {
            odometer.clear();
            setRecord((r) => ({ ...r, km }));
          }}
          keyboardType="number-pad"
          maxLength={9}
          testID="record-km"
        />
        <TextField
          label={m.recordCost}
          hint={m.recordCostHint}
          value={record.cost}
          onChangeText={(cost) => setRecord((r) => ({ ...r, cost }))}
          keyboardType="decimal-pad"
          maxLength={14}
          testID="record-cost"
        />
        <TextField
          label={m.recordNote}
          value={record.note}
          onChangeText={(note) => setRecord((r) => ({ ...r, note }))}
          maxLength={200}
          testID="record-note"
        />
        {odometer.question ? (
          <AppText accessibilityRole="alert" testID="odometer-question">
            {odometer.question}
          </AppText>
        ) : null}
        {recordError ? (
          <AppText accessibilityRole="alert" color={statusPalette.serious.foreground}>
            {recordError}
          </AppText>
        ) : null}
        {notice ? (
          <AppText accessibilityRole="alert" testID="record-notice">
            {notice}
          </AppText>
        ) : null}
        <Button
          label={odometer.question ? copy.odometerCheck.saveAnyway : m.recordSave}
          icon="checkmark-circle-outline"
          onPress={save}
          testID="record-save"
        />
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {m.intervalTitle}
        </AppText>
        <AppText color={colors.textSecondary} testID="interval-current">
          {`${intervalText(current)} (${status.custom ? m.intervalCustom : m.intervalGeneric})`}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {m.intervalHint}
        </AppText>
        <View style={styles.pair}>
          <View style={styles.flex}>
            <TextField
              label={m.intervalKm}
              value={kmText}
              onChangeText={setKmText}
              keyboardType="number-pad"
              maxLength={7}
              testID="interval-km"
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label={m.intervalMonths}
              value={monthsText}
              onChangeText={setMonthsText}
              keyboardType="number-pad"
              maxLength={3}
              testID="interval-months"
            />
          </View>
        </View>
        {intervalError ? (
          <AppText accessibilityRole="alert" color={statusPalette.serious.foreground}>
            {intervalError}
          </AppText>
        ) : null}
        <Button
          label={m.intervalSave}
          variant="secondary"
          onPress={saveInterval}
          testID="interval-save"
        />
        {status.custom ? (
          <Button
            label={m.intervalReset}
            variant="ghost"
            onPress={resetInterval}
            testID="interval-reset"
          />
        ) : null}
      </Card>

      {hidden ? null : (
        <Card>
          <AppText variant="subtitle" accessibilityRole="header">
            {m.hideTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{m.hideBody}</AppText>
          <Button label={m.hide} variant="ghost" onPress={toggleHidden} testID="maintenance-hide" />
        </Card>
      )}

      <Card testID="maintenance-logs">
        <AppText variant="subtitle" accessibilityRole="header">
          {m.historyTitle}
        </AppText>
        {logs.length === 0 ? (
          <AppText color={colors.textSecondary}>{m.historyEmpty}</AppText>
        ) : (
          logs.map((l) => (
            <View key={l.id} style={styles.log} testID="maintenance-log">
              <AppText variant="bodyStrong">
                {m.logLine(formatDate(l.at), l.km !== null ? formatThousands(l.km) : null)}
              </AppText>
              {l.note ? <AppText color={colors.textSecondary}>{l.note}</AppText> : null}
              <Button
                label={m.removeLog}
                variant="ghost"
                onPress={() =>
                  confirmDestructive(m.removeLogTitle, m.removeLogBody, () => {
                    removeService(l.id);
                    refreshRemindersNow();
                  })
                }
              />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  status: { gap: spacing.sm, paddingVertical: spacing.sm },
  remaining: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  pair: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  log: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
