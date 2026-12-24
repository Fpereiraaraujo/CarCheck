import { useRouter } from 'expo-router';
import { useState } from 'react';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, TextField } from '@/design-system/components';
import { useGoBack } from '@/features/shared/navigation';
import { comparePrice, formatBrlMinor, parseBrlMinor } from '@/features/purchase/marketPrice';
import { PurchaseFipeCard } from '@/features/purchase/PurchaseFipeCard';

const p = copy.purchase;

// A comparação avulsa não cria candidato nem altera uma cotação vinculada ao laudo.
export default function FipeScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const [reference, setReference] = useState('');
  const [asking, setAsking] = useState('');
  const price = parseBrlMinor(asking);
  const base = parseBrlMinor(reference);
  const validPrice = typeof price === 'number' && price > 0 ? price : null;
  const difference =
    validPrice !== null && typeof base === 'number' ? comparePrice(validPrice, base) : null;
  return (
    <Screen title={copy.features.items.fipe} onBack={goBack} testID="fipe-screen">
      <PurchaseFipeCard price={validPrice} year={null} binding={null} />
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {p.manualPrice}
        </AppText>
        <TextField
          testID="fipe-manual"
          keyboardType="decimal-pad"
          maxLength={20}
          label={p.referencePrice}
          value={reference}
          onChangeText={setReference}
        />
        <TextField
          testID="fipe-asking"
          keyboardType="decimal-pad"
          maxLength={20}
          label={p.askingPrice}
          value={asking}
          onChangeText={setAsking}
        />
        {price === 'INVALID' || base === 'INVALID' ? (
          <AppText>{p.badPrice}</AppText>
        ) : base === 0 || price === 0 ? (
          <AppText>{p.positivePrice}</AppText>
        ) : null}
        {difference ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite" testID="fipe-difference">
            {p.fipeRelative[difference.relative]} ·{' '}
            {p.fipeDifference(
              formatBrlMinor(difference.differenceMinor),
              difference.differencePercent.toFixed(2).replace('.', ',') + '%',
            )}
          </AppText>
        ) : null}
        <AppText variant="caption">{p.priceHint}</AppText>
      </Card>
      <Button variant="secondary" label={p.usePrice} onPress={() => router.push('/comprar')} />
    </Screen>
  );
}
