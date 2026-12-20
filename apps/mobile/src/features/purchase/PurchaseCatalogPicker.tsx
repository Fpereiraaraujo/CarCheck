import { useState } from 'react';

import { useCatalog } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card } from '@/design-system/components';
import { OptionList } from '@/features/vehicleSetup/OptionList';
import type { PurchaseDraft } from './purchaseDraft';

/** Seleciona apenas dados do catálogo local; não altera a Garagem. */
export function PurchaseCatalogPicker({
  onSelect,
  onCancel,
}: {
  onSelect: (patch: Partial<PurchaseDraft>) => void;
  onCancel: () => void;
}) {
  const pack = useCatalog();
  const [makeId, setMakeId] = useState<string | null>(null);
  const [modelId, setModelId] = useState<string | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const make = pack.makes.find((item) => item.id === makeId);
  const model = make?.models.find((item) => item.id === modelId);
  const selectedYear = model?.years.find((item) => item.year === year);
  const s = copy.vehicleSetup;
  return (
    <Card>
      <AppText variant="subtitle">{copy.purchase.catalogSelection}</AppText>
      <AppText variant="caption">
        {[make?.name, model?.name, year].filter(Boolean).join(' · ')}
      </AppText>
      {!make ? (
        <OptionList
          key="make"
          options={pack.makes.map((item) => ({ id: item.id, label: item.name }))}
          searchLabel={s.searchMake}
          onSelect={setMakeId}
          testID="purchase-catalog-make"
        />
      ) : !model ? (
        <OptionList
          key="model"
          options={make.models.map((item) => ({ id: item.id, label: item.name }))}
          searchLabel={s.searchModel}
          onSelect={setModelId}
          testID="purchase-catalog-model"
        />
      ) : !selectedYear ? (
        <OptionList
          key="year"
          options={model.years.map((item) => ({ id: String(item.year), label: String(item.year) }))}
          onSelect={(id) => setYear(Number(id))}
          testID="purchase-catalog-year"
        />
      ) : (
        <OptionList
          key="version"
          options={selectedYear.versions.map((item) => ({ id: item.id, label: item.name }))}
          onSelect={(id) => {
            const version = selectedYear.versions.find((item) => item.id === id);
            if (version)
              onSelect({
                make: make.name,
                model: model.name,
                year: String(selectedYear.year),
                version: version.name,
                fuel: version.fuel ? copy.vehicle.fuels[version.fuel] : '',
                transmission: version.transmission
                  ? copy.vehicle.transmissions[version.transmission]
                  : '',
              });
          }}
          testID="purchase-catalog-version"
        />
      )}
      <Button label={copy.purchase.manualEntry} variant="secondary" onPress={onCancel} />
    </Card>
  );
}
