import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ChoiceChips, NavRow, Screen } from '@/design-system/components';
import { makeStyles } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useDemoScenario } from '@/obd/ObdProvider';
import { APPEARANCES, setAppearance, useAppearance } from '@/preferences/appearance';

import { useGoBack } from '../shared/navigation';

/** Ajustes: tudo o que configura o app, num lugar só, separado do que se faz com o carro. */
export function SettingsScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const appearance = useAppearance();
  const demo = useDemoScenario();
  const s = copy.settings;
  return (
    <Screen title={s.title} onBack={goBack} testID="settings-screen">
      <Section title={s.sections.look}>
        <Card>
          <ChoiceChips
            label={copy.help.appearanceTitle}
            options={APPEARANCES.map((a) => ({ value: a, label: copy.help.appearances[a] }))}
            value={appearance}
            onChange={(a) => a && setAppearance(a)}
            testID="appearance"
          />
        </Card>
      </Section>

      <Section title={s.sections.scanner}>
        <NavRow
          icon="bluetooth"
          title={s.rows.autoConnect.title}
          subtitle={s.rows.autoConnect.subtitle}
          onPress={() => router.push('/conectar-sozinho')}
          testID="settings-auto-connect"
        />
        <NavRow
          icon="pulse-outline"
          title={s.rows.scannerTest.title}
          subtitle={s.rows.scannerTest.subtitle}
          onPress={() => router.push('/teste-scanner')}
          testID="settings-scanner-test"
        />
        <NavRow
          icon="shield-checkmark-outline"
          title={s.rows.safety.title}
          subtitle={s.rows.safety.subtitle}
          onPress={() => router.push('/seguranca')}
          testID="settings-safety"
        />
      </Section>

      <Section title={s.sections.notices}>
        <NavRow
          icon="notifications-outline"
          title={s.rows.alerts.title}
          subtitle={s.rows.alerts.subtitle}
          onPress={() => router.push('/alertas/configuracoes')}
          testID="settings-alerts"
        />
        <NavRow
          icon="eye-outline"
          title={s.rows.monitor.title}
          subtitle={s.rows.monitor.subtitle}
          onPress={() => router.push('/monitoramento')}
          testID="settings-monitor"
        />
      </Section>

      <Section title={s.sections.data}>
        <NavRow
          icon="save-outline"
          title={s.rows.backup.title}
          subtitle={s.rows.backup.subtitle}
          onPress={() => router.push('/copia')}
          testID="settings-backup"
        />
      </Section>

      <Section title={s.sections.help}>
        <NavRow
          icon="help-buoy-outline"
          title={s.rows.help.title}
          subtitle={s.rows.help.subtitle}
          onPress={() => router.push('/ajuda')}
          testID="settings-help"
        />
        <NavRow
          icon="lock-closed-outline"
          title={s.rows.privacy.title}
          subtitle={s.rows.privacy.subtitle}
          onPress={() => router.push('/privacidade')}
          testID="settings-privacy"
        />
      </Section>

      {demo ? (
        <Button
          label={copy.help.devScenarios}
          variant="secondary"
          onPress={() => router.push('/dev-cenarios')}
        />
      ) : null}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="subtitle" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  section: { gap: spacing.sm },
}));
