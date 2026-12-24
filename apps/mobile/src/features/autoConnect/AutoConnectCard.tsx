import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAutoConnect } from '@/autoConnect/AutoConnectProvider';
import type { AutoStatus } from '@/autoConnect/autoConnect';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

const a = copy.autoConnect;

export function statusText(s: AutoStatus): string | null {
  switch (s.status) {
    case 'SEARCHING':
      return a.status.SEARCHING;
    case 'CONNECTING':
      return a.status.CONNECTING(s.name);
    case 'CHECKING':
      return a.status.CHECKING;
    case 'CONNECTED':
      return a.status.CONNECTED(s.name);
    case 'WAITING':
      return a.status.WAITING;
    case 'GAVE_UP':
      return a.status.GAVE_UP;
    case 'NO_SCANNER':
      return a.status.NO_SCANNER;
    default:
      return null;
  }
}

/**
 * Cartão do Início com o "conectar sozinho": o que está fazendo agora e o resumo da checagem
 * rápida. Some quando não há nada a dizer (desligado ou parado).
 */
export function AutoConnectCard() {
  const { status, retry } = useAutoConnect();
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const text = statusText(status);
  if (!text) return null;
  // Conectado sem checagem: o selo do topo já diz "Conectado".
  if (status.status === 'CONNECTED' && !status.check && !status.moving) return null;
  const busy =
    status.status === 'SEARCHING' || status.status === 'CONNECTING' || status.status === 'CHECKING';
  const check = status.status === 'CONNECTED' ? status.check : null;
  return (
    <Card testID="auto-connect-card">
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/conectar-sozinho')}
        style={styles.row}
      >
        {busy ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Ionicons
            name={
              check
                ? check.faults > 0 || check.partial
                  ? 'alert-circle'
                  : 'checkmark-circle'
                : 'bluetooth'
            }
            size={22}
            color={check && check.faults > 0 ? statusPalette.attention.foreground : colors.accent}
          />
        )}
        <View style={styles.flex}>
          <AppText variant="bodyStrong" testID="auto-connect-status">
            {text}
          </AppText>
          {status.status === 'CONNECTED' && status.moving ? (
            <AppText color={colors.textSecondary} testID="auto-connect-moving">
              {a.checkMoving}
            </AppText>
          ) : null}
          {check ? (
            <AppText color={colors.textSecondary} testID="auto-connect-check">
              {[
                check.faults > 0 ? a.checkFaults(check.faults) : check.partial ? null : a.checkOk,
                check.partial ? a.checkPartial : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {check ? (
        <Button
          label={a.seeResult}
          variant="ghost"
          icon="document-text-outline"
          onPress={() => router.navigate('/resultado')}
        />
      ) : null}
      {status.status === 'GAVE_UP' || status.status === 'WAITING' ? (
        <Button label={a.tryNow} variant="secondary" onPress={retry} testID="auto-connect-retry" />
      ) : null}
      {status.status === 'NO_SCANNER' ? (
        <Button
          label={a.connectOnce}
          variant="secondary"
          icon="bluetooth"
          onPress={() => router.push('/conexao')}
        />
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, gap: spacing.xs },
}));
