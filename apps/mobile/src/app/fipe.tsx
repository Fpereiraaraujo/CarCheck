import { useRouter } from 'expo-router';
import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { ListRow, RowList, Screen } from '@/design-system/components';
import {
  FipeFinder,
  FipeOffer,
  FipeQuote,
  type FoundQuote,
} from '@/features/purchase/PurchaseFipeCard';
import { quotePatch } from '@/features/purchase/fipeCar';
import { createPurchaseCandidate, updatePurchaseDraft } from '@/features/purchase/purchaseDraft';
import { useGoBack } from '@/features/shared/navigation';
import { useVehicle } from '@/vehicle/vehicle';

const p = copy.purchase;

// A comparação avulsa só vira laudo quando a pessoa toca em levar o carro para a avaliação.
export default function FipeScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const car = useVehicle();
  const [quote, setQuote] = useState<FoundQuote | null>(null);
  const [reference, setReference] = useState('');
  const [asking, setAsking] = useState('');
  const offer = (
    <FipeOffer
      asking={asking}
      onAsking={setAsking}
      askingTestID="fipe-asking"
      quoted={quote?.reference.valueMinor ?? null}
      reference={reference}
      onReference={setReference}
    />
  );
  const evaluate = () => {
    const draft = quote ? createPurchaseCandidate(Date.now()) : null;
    if (quote && draft)
      updatePurchaseDraft(draft.id, {
        ...quotePatch(quote, null, Date.now()),
        askingPrice: asking,
      });
    router.push('/comprar');
  };
  return (
    <Screen title={copy.features.items.fipe} onBack={goBack} testID="fipe-screen">
      {quote ? (
        <>
          <FipeQuote reference={quote.reference} onChange={() => setQuote(null)} />
          {offer}
        </>
      ) : (
        <FipeFinder car={car} onFound={setQuote}>
          {offer}
        </FipeFinder>
      )}
      <RowList>
        <ListRow
          icon="car-outline"
          title={quote ? p.useQuote : p.usePrice}
          subtitle={p.usePriceHint}
          onPress={evaluate}
          testID="fipe-evaluate"
        />
      </RowList>
    </Screen>
  );
}
