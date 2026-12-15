import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  IconBadge,
  Screen,
  TextField,
} from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import {
  FUELS,
  MIN_YEAR,
  removeVehicle,
  saveVehicle,
  TRANSMISSIONS,
  useVehicle,
  validYear,
  vehicleName,
  type Fuel,
  type Transmission,
  type Vehicle,
} from '@/vehicle/vehicle';

import { vehicleDetails } from './vehicleText';

interface Draft {
  make: string;
  model: string;
  year: string;
  engine: string;
  transmission: Transmission | null;
  fuel: Fuel | null;
}

const toDraft = (v: Vehicle | null): Draft => ({
  make: v?.make ?? '',
  model: v?.model ?? '',
  year: v?.year ? String(v.year) : '',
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
  return {
    vehicle: {
      make,
      model,
      year,
      engine: d.engine.trim(),
      transmission: d.transmission,
      fuel: d.fuel,
    },
  };
}

export function VehicleScreen() {
  const confirmDestructive = useConfirmDestructive();
  const { colors } = useTheme();
  const styles = useStyles();
  const vehicle = useVehicle();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startEdit = () => {
    setError(null);
    setDraft(toDraft(vehicle));
  };

  if (draft) {
    // Atualização funcional: digitação rápida não perde letra por usar um rascunho antigo.
    const update = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
    const save = () => {
      const out = draftToVehicle(draft);
      if ('error' in out) {
        setError(out.error);
        return;
      }
      saveVehicle(out.vehicle);
      setDraft(null);
    };
    return (
      <Screen title={copy.vehicle.title} inTabs testID="vehicle-form">
        <AppText color={colors.textSecondary}>{copy.vehicle.intro}</AppText>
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
        {/* Botões no fim do formulário (não fixos): fixos com a barra de abas cobriam os campos. */}
        <View style={styles.footer}>
          <Button label={copy.vehicle.save} onPress={save} testID="vehicle-save" />
          <Button label={copy.vehicle.cancel} variant="ghost" onPress={() => setDraft(null)} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={copy.vehicle.title} inTabs testID="vehicle-screen">
      {vehicle ? (
        <>
          <Card glow testID="vehicle-card">
            <View style={styles.row}>
              <IconBadge name="car-sport" size={64} />
              <View style={styles.flex}>
                <AppText variant="subtitle" accessibilityRole="header">
                  {vehicleName(vehicle)}
                </AppText>
                {vehicleDetails(vehicle) ? (
                  <AppText color={colors.textSecondary}>{vehicleDetails(vehicle)}</AppText>
                ) : null}
              </View>
            </View>
          </Card>
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.vehicle.intro}
          </AppText>
          <Button
            label={copy.vehicle.edit}
            variant="secondary"
            icon="create-outline"
            onPress={startEdit}
          />
          <Button
            label={copy.vehicle.remove}
            variant="ghost"
            onPress={() =>
              confirmDestructive(copy.vehicle.removeTitle, copy.vehicle.removeBody, removeVehicle)
            }
          />
        </>
      ) : (
        <Card glow>
          <IconBadge name="car-sport-outline" size={64} />
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.vehicle.emptyTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{copy.vehicle.emptyBody}</AppText>
          <Button
            label={copy.vehicle.add}
            icon="add-circle-outline"
            onPress={startEdit}
            testID="vehicle-add"
          />
        </Card>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  footer: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
}));
