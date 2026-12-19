import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ChoiceChips, TextField } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import {
  FUELS,
  MIN_YEAR,
  TRANSMISSIONS,
  validYear,
  type Fuel,
  type Transmission,
  type Vehicle,
} from '@/vehicle/vehicle';

export interface Draft {
  make: string;
  model: string;
  year: string;
  version?: string;
  engine: string;
  transmission: Transmission | null;
  fuel: Fuel | null;
}

export const toDraft = (v: Partial<Vehicle> | null): Draft => ({
  make: v?.make ?? '',
  model: v?.model ?? '',
  year: v?.year ? String(v.year) : '',
  version: v?.version ?? '',
  engine: v?.engine ?? '',
  transmission: v?.transmission ?? null,
  fuel: v?.fuel ?? null,
});

/** Valida o rascunho. Ano vazio é permitido; ano preenchido precisa ser plausível. */
export function draftToVehicle(
  d: Draft,
  nowYear = new Date().getFullYear(),
): { vehicle: Vehicle } | { error: string } {
  const make = d.make.trim();
  const model = d.model.trim();
  if (!make && !model) return { error: copy.vehicle.needName };
  const year = d.year.trim() ? validYear(d.year, nowYear) : null;
  if (d.year.trim() && year === null) return { error: copy.vehicle.badYear(MIN_YEAR, nowYear + 1) };
  const vehicle: Vehicle = {
    make,
    model,
    year,
    engine: d.engine.trim(),
    transmission: d.transmission,
    fuel: d.fuel,
  };
  const version = d.version?.trim();
  if (version) vehicle.version = version;
  return { vehicle };
}

/**
 * Cadastro à mão: para carro fora do catálogo ou para corrigir algo. Botões no fim do
 * formulário (não fixos): fixos com a barra de abas cobriam os campos.
 */
export function VehicleForm({
  initial,
  onSave,
  onCancel,
  saveLabel = copy.vehicle.save,
  cancelLabel = copy.vehicle.cancel,
}: {
  initial: Partial<Vehicle> | null;
  /** Devolve uma mensagem de erro para mostrar, ou null se salvou. */
  onSave: (v: Vehicle) => string | null;
  onCancel: () => void;
  saveLabel?: string;
  cancelLabel?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [error, setError] = useState<string | null>(null);
  // Atualização funcional: digitação rápida não perde letra por usar um rascunho antigo.
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const save = () => {
    const out = draftToVehicle(draft);
    if ('error' in out) {
      setError(out.error);
      return;
    }
    setError(onSave(out.vehicle));
  };
  return (
    <>
      <Card glow>
        <TextField
          label={copy.vehicle.make}
          hint={copy.vehicle.makeHint}
          value={draft.make}
          onChangeText={(make) => update({ make })}
          autoCapitalize="words"
          maxLength={40}
          testID="vehicle-make"
        />
        <TextField
          label={copy.vehicle.model}
          hint={copy.vehicle.modelHint}
          value={draft.model}
          onChangeText={(model) => update({ model })}
          autoCapitalize="words"
          maxLength={40}
          testID="vehicle-model"
        />
        <TextField
          label={copy.vehicle.year}
          hint={copy.vehicle.yearHint}
          value={draft.year}
          onChangeText={(year) => update({ year: year.replace(/\D/g, '') })}
          keyboardType="number-pad"
          maxLength={4}
          testID="vehicle-year"
        />
        <TextField
          label={copy.vehicle.versionLabel}
          hint={copy.vehicle.versionHint}
          value={draft.version ?? ''}
          onChangeText={(version) => update({ version })}
          maxLength={60}
          testID="vehicle-version"
        />
        <TextField
          label={copy.vehicle.engine}
          hint={copy.vehicle.engineHint}
          value={draft.engine}
          onChangeText={(engine) => update({ engine })}
          maxLength={20}
          testID="vehicle-engine"
        />
        <ChoiceChips
          label={copy.vehicle.transmission}
          options={TRANSMISSIONS.map((t) => ({ value: t, label: copy.vehicle.transmissions[t] }))}
          value={draft.transmission}
          onChange={(transmission) => update({ transmission })}
          testID="vehicle-transmission"
        />
        <ChoiceChips
          label={copy.vehicle.fuel}
          options={FUELS.map((f) => ({ value: f, label: copy.vehicle.fuels[f] }))}
          value={draft.fuel}
          onChange={(fuel) => update({ fuel })}
          testID="vehicle-fuel"
        />
        {error ? (
          <AppText accessibilityRole="alert" color={colors.accent} testID="vehicle-error">
            {error}
          </AppText>
        ) : null}
      </Card>
      <View style={styles.footer}>
        <Button label={saveLabel} onPress={save} testID="vehicle-save" />
        <Button label={cancelLabel} variant="ghost" onPress={onCancel} testID="vehicle-cancel" />
      </View>
    </>
  );
}

const useStyles = makeStyles(() => ({
  footer: { gap: spacing.sm },
}));
