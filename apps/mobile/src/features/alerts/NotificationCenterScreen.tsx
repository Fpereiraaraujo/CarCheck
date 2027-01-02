import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { activeAlerts, markAlertsRead, unreadCount, useAlertsState } from '@/alerts/store';
import { ALERT_CATEGORIES, type Alert, type AlertCategory } from '@/alerts/types';
import { DEMO_CAR } from '@/alerts/runtime';
import { copy } from '@/copy/pt-BR';
import { AppText, EmptyState, Screen } from '@/design-system/components';
import { RoundIconButton } from '@/design-system/components/RoundIconButton';
import { formatShortWhen, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, touch } from '@/design-system/tokens';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { AlertHighlight, AlertRow } from './AlertRow';
import { CATEGORY_ICON, clock, dayGroup } from './alertVisual';
import { FilterChips } from './FilterChips';

const a = copy.alerts;
type Filter = 'all' | 'unread' | 'critical' | 'archived' | AlertCategory;

const matches = (x: Alert, filter: Filter): boolean => {
  if (filter === 'archived') return x.archivedAt !== undefined;
  if (x.archivedAt !== undefined) return false;
  if (filter === 'all') return true;
  if (filter === 'unread') return x.readAt === undefined;
  if (filter === 'critical') return x.severity === 'critical';
  return x.category === filter;
};

/**
 * Central de notificações: primeiro o que continua aberto e pede atenção (o mais sério em
 * destaque), depois o resto por dia. Uma linha só de filtros, e só com os que têm conteúdo.
 */
export function NotificationCenterScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const state = useAlertsState();
  const garage = useGarage();
  const [filter, setFilter] = useState<Filter>('all');
  const [car, setCar] = useState<string>('all');
  const [now] = useState(nowMs);

  const carName = (id: string): string | null =>
    id === DEMO_CAR
      ? a.demoCar
      : (garage.cars.find((c) => c.id === id) &&
          vehicleName(garage.cars.find((c) => c.id === id)!)) ||
        null;
  const carsWithAlerts = [...new Set(state.alerts.map((x) => x.carId))];
  const showCarFilter = carsWithAlerts.length > 1;

  const byCar = useMemo(
    () => state.alerts.filter((x) => car === 'all' || x.carId === car),
    [state.alerts, car],
  );
  const options = (['all', 'unread', 'critical', ...ALERT_CATEGORIES, 'archived'] as const)
    .map((value) => ({ value, count: byCar.filter((x) => matches(x, value)).length }))
    // O filtro escolhido fica, mesmo vazio: a pessoa precisa ver em qual está.
    .filter((o) => o.count > 0 || o.value === 'all' || o.value === filter);

  const list = useMemo(
    () => byCar.filter((x) => matches(x, filter)).sort((x, y) => y.updatedAt - x.updatedAt),
    [byCar, filter],
  );
  const attention = useMemo(
    () =>
      activeAlerts({ ...state, alerts: byCar }).filter(
        (x) => x.severity === 'critical' || x.severity === 'warning',
      ),
    [state, byCar],
  );
  // Com filtro, a lista é só por dia: a pessoa já escolheu o que quer ver.
  const pinned = filter === 'all' ? attention : [];
  const rest = pinned.length ? list.filter((x) => !pinned.includes(x)) : list;

  const groups: { title: string; items: Alert[] }[] = [];
  for (const item of rest) {
    const title = dayGroup(item.updatedAt, now, a.today, a.yesterday);
    const g = groups.at(-1);
    if (g?.title === title) g.items.push(item);
    else groups.push({ title, items: [item] });
  }
  const unread = unreadCount(state);
  const filtered = filter !== 'all' || car !== 'all';
  const item = (alert: Alert, when: string) => ({
    alert,
    when,
    carName: showCarFilter ? carName(alert.carId) : null,
    onPress: () => router.push({ pathname: '/alertas/[id]', params: { id: alert.id } }),
  });
  const [first, ...others] = pinned;

  return (
    <Screen
      title={a.title}
      onBack={goBack}
      testID="notification-center"
      headerRight={
        <RoundIconButton
          icon="options-outline"
          label={a.settings}
          onPress={() => router.push('/alertas/configuracoes')}
          testID="alerts-settings"
        />
      }
    >
      {state.alerts.length ? (
        <View style={styles.summary}>
          <View style={styles.flex}>
            <AppText variant="subtitle">{a.openCount(attention.length)}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {a.unreadSummary(unread)}
            </AppText>
          </View>
          {unread > 0 ? (
            <Pressable
              onPress={() => markAlertsRead('ALL', nowMs())}
              accessibilityRole="button"
              accessibilityLabel={a.markAllRead}
              testID="alerts-mark-all"
              style={({ pressed }) => [styles.markAll, pressed && styles.pressed]}
            >
              <Ionicons name="checkmark-done" size={20} color={colors.accent} />
              <AppText variant="label" color={colors.accent}>
                {a.markAllShort}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {options.length > 1 ? (
        <FilterChips
          label={a.title}
          value={filter}
          onChange={setFilter}
          testID="alerts-view"
          options={options.map(({ value, count }) =>
            value in a.categories
              ? {
                  value,
                  count,
                  label: a.categories[value as AlertCategory],
                  icon: CATEGORY_ICON[value as AlertCategory],
                }
              : { value, count, label: a.filters[value as keyof typeof a.filters] },
          )}
        />
      ) : null}
      {showCarFilter ? (
        <FilterChips
          label={a.carFilter}
          value={car}
          onChange={setCar}
          testID="alerts-car"
          options={[
            { value: 'all', label: a.allCars },
            ...carsWithAlerts.map((id) => ({ value: id, label: carName(id) ?? a.noCar })),
          ]}
        />
      ) : null}

      {list.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title={filtered ? a.emptyFiltered : a.empty}
          body={filtered ? undefined : a.emptyHint}
          testID="alerts-empty"
        />
      ) : null}

      {first ? (
        <View style={styles.group} testID="alerts-attention">
          <AppText variant="section" accessibilityRole="header">
            {a.attention}
          </AppText>
          <AlertHighlight {...item(first, formatShortWhen(first.updatedAt, now))} />
          {others.map((x) => (
            <AlertRow
              key={x.id}
              {...item(
                x,
                dayGroup(x.updatedAt, now, a.today, a.yesterday) === a.today
                  ? clock(x.updatedAt)
                  : dayGroup(x.updatedAt, now, a.today, a.yesterday),
              )}
            />
          ))}
        </View>
      ) : null}
      {groups.map((g) => (
        <View key={g.title} style={styles.group}>
          <AppText variant="section" accessibilityRole="header">
            {g.title}
          </AppText>
          {g.items.map((x) => (
            <AlertRow key={x.id} {...item(x, clock(x.updatedAt))} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  group: { gap: spacing.sm, marginTop: spacing.xs },
  flex: { flex: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  markAll: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: spacing.md,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
}));
