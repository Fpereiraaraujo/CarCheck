import { useRouter } from 'expo-router';

import { setAutoSettings, savedScanner, useAutoSettings } from '@/autoConnect/autoConnect';
import { useAutoConnect } from '@/autoConnect/AutoConnectProvider';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  Screen,
  SwitchRow,
  ExpandRow,
  RowList,
} from '@/design-system/components';
import { useTheme } from '@/design-system/theme';

import { useGoBack } from '../shared/navigation';
import { statusText } from './AutoConnectCard';

const a = copy.autoConnect;

/** Ajustes do "conectar sozinho". */
export function AutoConnectScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { colors } = useTheme();
  const settings = useAutoSettings();
  const { status, retry } = useAutoConnect();
  const scanner = savedScanner();
  const text = statusText(status);
  return (
    <Screen title={a.title} onBack={goBack} testID="auto-connect-screen">
      <Card>
        <SwitchRow
          label={a.enabled}
          value={settings.enabled}
          onChange={(v) => {
            setAutoSettings({ enabled: v });
            if (v) retry();
          }}
          testID="auto-connect-enabled"
        />
        <SwitchRow
          label={a.quickCheck}
          hint={a.quickCheckHint}
          value={settings.quickCheck}
          disabled={!settings.enabled}
          onChange={(v) => setAutoSettings({ quickCheck: v })}
          testID="auto-connect-quick"
        />
      </Card>
      <Card>
        <AppText variant="bodyStrong">
          {scanner ? a.savedScanner(scanner.name || '—') : a.noSavedScanner}
        </AppText>
        {settings.enabled && text ? <AppText color={colors.textSecondary}>{text}</AppText> : null}
        {scanner ? (
          settings.enabled ? (
            <Button label={a.tryNow} variant="secondary" onPress={retry} />
          ) : null
        ) : (
          <Button label={a.connectOnce} icon="bluetooth" onPress={() => router.push('/conexao')} />
        )}
      </Card>
      <RowList inset={16}>
        <ExpandRow title={a.howTitle}>
          <AppText color={colors.textSecondary}>{a.intro}</AppText>
          <BulletList items={a.how} />
        </ExpandRow>
      </RowList>
    </Screen>
  );
}
