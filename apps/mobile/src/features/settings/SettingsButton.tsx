import { useRouter } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { RoundIconButton } from '@/design-system/components';

/** Engrenagem do cabeçalho: abre os Ajustes (tema, scanner, avisos e ajuda). */
export function SettingsButton({ testID = 'open-settings' }: { testID?: string }) {
  const router = useRouter();
  return (
    <RoundIconButton
      icon="settings-outline"
      label={copy.settings.open}
      onPress={() => router.push('/ajustes')}
      testID={testID}
    />
  );
}
