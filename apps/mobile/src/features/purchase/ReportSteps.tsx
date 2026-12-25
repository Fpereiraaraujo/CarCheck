import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, type IconName } from '@/design-system/tokens';

export type ReportStep = 'inspection' | 'scanner' | 'fipe' | 'report';
const STEPS: readonly { id: ReportStep; icon: IconName }[] = [
  { id: 'inspection', icon: 'clipboard-outline' },
  { id: 'scanner', icon: 'hardware-chip-outline' },
  { id: 'fipe', icon: 'cash-outline' },
  { id: 'report', icon: 'document-text-outline' },
];

/**
 * As partes do laudo de compra, lado a lado. Com `done`, as prontas ganham o sinal verde (o texto
 * lido também diz "pronto": nunca só a cor).
 */
export function ReportSteps({ done = [] }: { done?: readonly ReportStep[] }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const t = copy.home.highlights.purchase;
  return (
    <View style={styles.row}>
      {STEPS.map(({ id, icon }) => {
        const ready = done.includes(id);
        return (
          <View
            key={id}
            style={styles.step}
            accessible
            accessibilityLabel={ready ? t.stepDone(t.steps[id]) : t.steps[id]}
          >
            <View
              style={[
                styles.icon,
                { backgroundColor: ready ? statusPalette.ok.background : colors.primarySoft },
              ]}
            >
              <Ionicons
                name={ready ? 'checkmark' : icon}
                size={22}
                color={ready ? statusPalette.ok.foreground : colors.accent}
                importantForAccessibility="no"
              />
            </View>
            <AppText variant="label" numberOfLines={1} adjustsFontSizeToFit>
              {t.steps[id]}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: spacing.sm },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
