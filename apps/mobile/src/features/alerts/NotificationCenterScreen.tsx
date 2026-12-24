import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { markAlertsRead, unreadCount, useAlertsState } from '@/alerts/store';
import { ALERT_CATEGORIES, type Alert, type AlertCategory } from '@/alerts/types';
import { DEMO_CAR } from '@/alerts/runtime';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, EmptyState, RowList, Screen } from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { AlertRow } from './AlertRow';
import { dayGroup } from './alertVisual';
import { FilterChips } from './FilterChips';

const a = copy.alerts;
type View_ = 'all' | 'unread' | 'warning' | 'critical' | 'archived';

/** Central de notificações: histórico persistente, filtros, grupos por dia e "marcar como lidas". */
export function NotificationCenterScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const state = useAlertsState();
  const garage = useGarage();
  const [view, setView] = useState<View_>('all');
  const [category, setCategory] = useState<AlertCategory | 'all'>('all');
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
  const categories = ALERT_CATEGORIES.filter((c) => state.alerts.some((x) => x.category === c));

  const list = useMemo(() => {
    return state.alerts
      .filter((x) =>
        view === 'archived' ? x.archivedAt !== undefined : x.archivedAt === undefined,
      )
      .filter((x) => view !== 'unread' || x.readAt === undefined)
      .filter((x) => view !== 'warning' || x.severity === 'warning')
      .filter((x) => view !== 'critical' || x.severity === 'critical')
      .filter((x) => category === 'all' || x.category === category)
      .filter((x) => car === 'all' || x.carId === car)
      .sort((x, y) => y.updatedAt - x.updatedAt);
  }, [state.alerts, view, category, car]);

  const groups: { title: string; items: Alert[] }[] = [];
  for (const item of list) {
    const title = dayGroup(item.updatedAt, now, a.today, a.yesterday);
    const g = groups.at(-1);
    if (g?.title === title) g.items.push(item);
    else groups.push({ title, items: [item] });
  }
  const unread = unreadCount(state);
  const filtered = view !== 'all' || category !== 'all' || car !== 'all';

  return (
    <Screen
      title={a.title}
      onBack={goBack}
      testID="notification-center"
      footer={
        unread > 0 ? (
          <Button
            label={a.markAllRead}
            variant="secondary"
            icon="checkmark-done-outline"
            onPress={() => markAlertsRead('ALL', nowMs())}
            testID="alerts-mark-all"
          />
        ) : undefined
      }
    >
      <FilterChips
        label={a.title}
        value={view}
        onChange={setView}
        testID="alerts-view"
        options={(['all', 'unread', 'warning', 'critical', 'archived'] as const).map((v) => ({
          value: v,
          label: a.filters[v],
        }))}
      />
      {categories.length > 1 ? (
        <FilterChips
          label={a.categoryFilter}
          value={category}
          onChange={setCategory}
          testID="alerts-category"
          options={[
            { value: 'all' as const, label: a.filters.all },
            ...categories.map((c) => ({ value: c, label: a.categories[c] })),
          ]}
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

      {groups.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title={filtered ? a.emptyFiltered : a.empty}
          body={filtered ? undefined : a.emptyHint}
          testID="alerts-empty"
        />
      ) : (
        groups.map((g) => (
          <View key={g.title} style={styles.group}>
            <AppText variant="label" color={colors.textSecondary} accessibilityRole="header">
              {g.title}
            </AppText>
            <RowList inset={72}>
              {g.items.map((item) => (
                <AlertRow
                  key={item.id}
                  alert={item}
                  carName={showCarFilter ? carName(item.carId) : null}
                  onPress={() =>
                    router.push({ pathname: '/alertas/[id]', params: { id: item.id } })
                  }
                />
              ))}
            </RowList>
          </View>
        ))
      )}

      <Button
        label={a.settings}
        variant="ghost"
        icon="settings-outline"
        onPress={() => router.push('/alertas/configuracoes')}
        testID="alerts-settings"
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  group: { gap: spacing.sm },
}));
