import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  IconBadge,
  Screen,
  StatusPill,
} from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useVehicle } from '@/vehicle/vehicle';

import { ActiveCarChip } from '../vehicleSetup/ActiveCarChip';

/**
 * Mecânico IA: ainda sem backend (M5). Mostra o que vai fazer e deixa claro que não está
 * disponível. Nenhuma resposta simulada, nenhuma conversa fingida.
 */
export function AiScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const vehicle = useVehicle();
  const a = copy.ai;
  return (
    <Screen title={a.title} inTabs testID="ai-screen">
      <StatusPill tone="info" label={a.badge} testID="ai-soon" />
      {/* O carro em uso é o contexto que o assistente vai receber (sem placa, chassi ou dono). */}
      <ActiveCarChip car={vehicle} testID="ai-car" />
      <Card>
        <View style={styles.row}>
          <IconBadge name="sparkles-outline" />
          <AppText style={styles.flex}>{a.intro}</AppText>
        </View>
      </Card>
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {a.willDo}
        </AppText>
        <BulletList items={a.items} />
        <AppText variant="caption" color={colors.textSecondary}>
          {a.limits}
        </AppText>
      </Card>
      <AppText color={colors.textSecondary}>{a.notYet}</AppText>
      <Button
        label={a.seeResult}
        variant="secondary"
        icon="document-text-outline"
        onPress={() => router.navigate('/resultado')}
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
}));
