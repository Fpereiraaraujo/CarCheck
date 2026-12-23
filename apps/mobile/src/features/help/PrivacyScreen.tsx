import { Linking } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, BulletList, Button, Card, Screen } from '@/design-system/components';
import { useTheme } from '@/design-system/theme';
import { PUBLISHER, publisherLines } from '@/publisher';

import { useGoBack } from '../shared/navigation';

/** Política de privacidade inteira dentro do app (exigência do Google Play); lê sem internet. */
export function PrivacyScreen() {
  const { colors } = useTheme();
  const goBack = useGoBack();
  const p = copy.privacy;
  const contact = publisherLines();
  const url = PUBLISHER.privacyUrl;
  return (
    <Screen title={p.title} onBack={goBack} testID="privacy-screen">
      <Card>
        <AppText variant="bodyStrong">{p.summary}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {p.updated}
        </AppText>
      </Card>
      {p.sections.map((section) => (
        <Card key={section.title}>
          <AppText variant="subtitle" accessibilityRole="header">
            {section.title}
          </AppText>
          <BulletList items={section.items} />
        </Card>
      ))}
      {contact.length > 0 ? (
        <Card testID="privacy-contact">
          <AppText variant="subtitle" accessibilityRole="header">
            {p.contactTitle}
          </AppText>
          {contact.map((line) => (
            <AppText key={line}>{line}</AppText>
          ))}
        </Card>
      ) : null}
      {url ? (
        <Button
          label={p.openOnline}
          variant="ghost"
          onPress={() => void Linking.openURL(url)}
          testID="privacy-online"
        />
      ) : null}
    </Screen>
  );
}
