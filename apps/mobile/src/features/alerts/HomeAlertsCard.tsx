import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { activeAlerts, useAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, MoreInfo } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

import { AlertRow } from './AlertRow';

const h = copy.alerts.home;
const MAX = 3;

/**
 * "Atenção ao seu veículo" na Início: até 3 alertas ativos do carro (ou da demonstração).
 * Sem alertas, uma linha discreta: ausência de alerta não quer dizer carro sem problemas.
 */
export function HomeAlertsCard({ carId }: { carId: string | null }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const all = activeAlerts(useAlertsState());
  const list = carId ? all.filter((a) => a.carId === carId || a.carId === 'demo') : all;
  if (!list.length)
    return (
      <View testID="home-alerts-none">
        <AppText variant="caption" color={colors.textSecondary}>
          {h.none}
        </AppText>
        <MoreInfo text={h.noneNote} />
      </View>
    );
  return (
    <View style={styles.wrap} testID="home-alerts">
      <View style={styles.head}>
        <AppText variant="subtitle" accessibilityRole="header">
          {h.title}
        </AppText>
        <AppText variant="caption" color={colors.accent}>
          {h.count(list.length)}
        </AppText>
      </View>
      {list.slice(0, MAX).map((a) => (
        <AlertRow
          key={a.id}
          alert={a}
          carName={null}
          onPress={() => router.push({ pathname: '/alertas/[id]', params: { id: a.id } })}
        />
      ))}
      <Button
        label={h.seeAll}
        variant="ghost"
        icon="notifications-outline"
        onPress={() => router.push('/alertas')}
        testID="home-alerts-all"
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { gap: spacing.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
}));
