import { useRouter } from 'expo-router';
import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { Screen } from '@/design-system/components';
import { FipeOffer, PurchaseFipeCard } from '@/features/purchase/PurchaseFipeCard';
import { ListRow, RowList } from '@/features/purchase/PurchaseParts';
import { parseBrlMinor } from '@/features/purchase/marketPrice';
import { useGoBack } from '@/features/shared/navigation';

const p = copy.purchase;

// A comparação avulsa não cria candidato nem altera uma cotação vinculada ao laudo.
export default function FipeScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const [reference, setReference] = useState('');
  const [asking, setAsking] = useState('');
  const price = parseBrlMinor(asking);
  return (
    <Screen title={copy.features.items.fipe} onBack={goBack} testID="fipe-screen">
      <FipeOffer
        asking={asking}
        onAsking={setAsking}
        askingTestID="fipe-asking"
        reference={reference}
        onReference={setReference}
      />
      <PurchaseFipeCard
        price={typeof price === 'number' && price > 0 ? price : null}
        year={null}
        binding={null}
      />
      <RowList>
        <ListRow
          icon="car-outline"
          title={p.usePrice}
          subtitle={p.usePriceHint}
          onPress={() => router.push('/comprar')}
        />
      </RowList>
    </Screen>
  );
}
