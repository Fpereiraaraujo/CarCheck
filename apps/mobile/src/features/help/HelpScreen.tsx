import { useRouter } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen } from '@/design-system/components';
import { colors } from '@/design-system/tokens';
import { useDemoScenario } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';

export function HelpScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const demo = useDemoScenario();
  return (
    <Screen title={copy.help.title} onBack={goBack} testID="help-screen">
      {copy.help.items.map((item) => (
        <Card key={item.q}>
          <AppText variant="bodyStrong" accessibilityRole="header">
            {item.q}
          </AppText>
          <AppText color={colors.textSecondary}>{item.a}</AppText>
        </Card>
      ))}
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
