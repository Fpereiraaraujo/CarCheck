import { useRouter } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Screen } from '@/design-system/components';

const c = copy.notFound;

/** Link ou atalho antigo que não existe mais: explica e leva ao Início. */
export function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen title={c.title} testID="not-found-screen">
      <AppText>{c.body}</AppText>
      <Button label={c.home} onPress={() => router.replace('/')} testID="not-found-home" />
    </Screen>
  );
}
