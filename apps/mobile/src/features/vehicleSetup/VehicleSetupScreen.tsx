import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useCatalog } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ChoiceChips, Screen } from '@/design-system/components';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { preferences } from '@/preferences/preferences';
import { getGarage, MAX_CARS, vehicleName, type Vehicle } from '@/vehicle/vehicle';

import { BrandMark } from './BrandMark';
import { saveSetupVehicle } from './carActions';
import { OptionList } from './OptionList';
import { StepProgress } from './StepProgress';
import { VehicleForm } from './VehicleForm';
import {
  afterWelcome,
  chooseMake,
  chooseModel,
  chooseVersion,
  chooseYear,
  gearboxLabel,
  initialWizard,
  manualSeed,
  picked,
  previousStep,
  PROGRESS_STEPS,
  toManual,
  vehicleFromSelection,
  type WizardState,
} from './wizard';
import { useGoBack, useSystemBack } from '../shared/navigation';

type IconName = keyof typeof Ionicons.glyphMap;

export type SetupMode = 'onboarding' | 'add' | 'edit';

/**
 * Cadastro do veículo em passos: marca → modelo → ano → versão → conferência, com busca em
 * cada lista. Sem catálogo, ou se o carro não estiver nele, cadastro manual. Usado no primeiro
 * acesso (com boas-vindas), para adicionar outro carro e para trocar o modelo de um carro.
 */
export function VehicleSetupScreen({
  mode,
  carId,
  manual = false,
}: {
  mode: SetupMode;
  carId?: string | null;
  /** Abre direto no cadastro manual ("Editar à mão"). */
  manual?: boolean;
}) {
  const pack = useCatalog();
  const router = useRouter();
  const goBack = useGoBack();
  const { colors } = useTheme();
  const styles = useStyles();
  const editCar = mode === 'edit' ? (getGarage().cars.find((c) => c.id === carId) ?? null) : null;
  const welcome = mode === 'onboarding';
  const [state, setState] = useState<WizardState>(() =>
    initialWizard(pack, { welcome, car: editCar, manual }),
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const s = copy.vehicleSetup;
  const p = picked(pack, state);
  const full = mode !== 'edit' && getGarage().cars.length >= MAX_CARS;

  const finish = () => {
    if (welcome) router.replace('/');
    else goBack();
  };
  const save = (v: Vehicle): string | null => {
    const err = saveSetupVehicle(v, editCar?.id ?? null);
    if (!err) finish();
    return err;
  };
  const back = () => {
    setSaveError(null);
    const prev = previousStep(state, welcome);
    if (prev) setState(prev);
    else goBack();
  };
  const skip = () => {
    preferences().set('onboarding.done', '1');
    router.replace('/');
  };
  useSystemBack(() => {
    const prev = previousStep(state, welcome);
    if (!prev) return false;
    setSaveError(null);
    setState(prev);
    return true;
  });

  const title =
    state.step === 'welcome'
      ? s.welcomeTitle
      : mode === 'edit'
        ? s.editTitle
        : mode === 'add'
          ? s.addTitle
          : s.welcomeTitle;
  const progressIndex = PROGRESS_STEPS.indexOf(state.step);

  const makeOptions = useMemo(
    () =>
      pack.makes.map((m) => ({
        id: m.id,
        label: m.name,
        leading: <BrandMark name={m.name} logo={m.logo} size={36} />,
      })),
    [pack],
  );
  const modelOptions = useMemo(
    () =>
      (p.make?.models ?? []).map((m) => {
        const years = m.years.map((y) => y.year);
        const range =
          years.length > 1 ? `${Math.min(...years)}–${Math.max(...years)}` : String(years[0] ?? '');
        return { id: m.id, label: m.name, detail: range };
      }),
    [p.make],
  );
  const versionOptions = useMemo(() => {
    const year = p.model?.years.find((y) => y.year === state.year);
    return (year?.versions ?? []).map((v) => ({
      id: v.id,
      label: v.name,
      detail: [
        v.engine ? copy.vehicle.engineLabel(v.engine) : '',
        gearboxLabel(v.gearbox, s.gearbox, s.gears) ??
          (v.transmission ? copy.vehicle.transmissions[v.transmission] : ''),
        v.fuel ? copy.vehicle.fuels[v.fuel] : '',
      ]
        .filter(Boolean)
        .join(' · '),
    }));
  }, [p.model, state.year, s]);

  const notFound = (
    <Button
      label={s.notFound}
      variant="ghost"
      icon="create-outline"
      onPress={() => setState(toManual)}
      accessibilityHint={s.notFoundHint}
      testID="setup-not-found"
    />
  );

  const crumbs = [p.make?.name, p.model?.name, state.year ?? undefined]
    .filter((x) => x !== undefined && x !== null)
    .join(' · ');

  let body: React.ReactNode;
  switch (state.step) {
    case 'welcome':
      body = (
        <>
          <Card glow>
            <View style={styles.heroIcon}>
              <Ionicons name="car-sport" size={40} color={colors.accent} />
            </View>
            <AppText>{s.welcomeIntro}</AppText>
          </Card>
          {copy.onboarding.items.map((item) => (
            <Card key={item.title}>
              <View style={styles.row}>
                <View style={styles.icon}>
                  <Ionicons name={item.icon as IconName} size={22} color={colors.accent} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong" accessibilityRole="header">
                    {item.title}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {item.body}
                  </AppText>
                </View>
              </View>
            </Card>
          ))}
          <Button
            label={s.welcomeStart}
            icon="car-sport-outline"
            onPress={() => setState(afterWelcome(pack))}
            testID="setup-start"
          />
          <Button label={s.welcomeSkip} variant="ghost" onPress={skip} testID="setup-skip" />
          <Button
            label={s.welcomePurchase}
            variant="secondary"
            onPress={() => {
              preferences().set('onboarding.done', '1');
              router.replace('/comprar');
            }}
            testID="setup-purchase"
          />
        </>
      );
      break;
    case 'make':
      body = (
        <>
          <AppText variant="subtitle" accessibilityRole="header">
            {s.steps.make}
          </AppText>
          <OptionList
            options={makeOptions}
            searchLabel={s.searchMake}
            selectedId={state.makeId}
            onSelect={(id) => setState((st) => chooseMake(st, id))}
            testID="setup-make"
          />
          {notFound}
        </>
      );
      break;
    case 'model':
      body = (
        <>
          <AppText variant="subtitle" accessibilityRole="header">
            {s.steps.model}
          </AppText>
          {crumbs ? <AppText color={colors.accent}>{crumbs}</AppText> : null}
          <OptionList
            options={modelOptions}
            searchLabel={s.searchModel}
            selectedId={state.modelId}
            onSelect={(id) => setState((st) => chooseModel(st, id))}
            testID="setup-model"
          />
          {notFound}
        </>
      );
      break;
    case 'year':
      body = (
        <>
          <AppText variant="subtitle" accessibilityRole="header">
            {s.steps.year}
          </AppText>
          {crumbs ? <AppText color={colors.accent}>{crumbs}</AppText> : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {s.yearHint}
          </AppText>
          <ChoiceChips
            label={copy.vehicle.year}
            options={(p.model?.years ?? []).map((y) => ({
              value: String(y.year),
              label: String(y.year),
            }))}
            value={state.year !== null ? String(state.year) : null}
            onChange={(y) => {
              const year = Number(y ?? state.year);
              if (Number.isInteger(year)) setState((st) => chooseYear(st, year));
            }}
            testID="setup-year"
          />
          {notFound}
        </>
      );
      break;
    case 'version':
      body = (
        <>
          <AppText variant="subtitle" accessibilityRole="header">
            {s.steps.version}
          </AppText>
          {crumbs ? <AppText color={colors.accent}>{crumbs}</AppText> : null}
          <OptionList
            options={versionOptions}
            {...(versionOptions.length > 8 ? { searchLabel: s.searchVersion } : {})}
            selectedId={state.versionId}
            onSelect={(id) => setState((st) => chooseVersion(st, id))}
            testID="setup-version"
          />
          {notFound}
        </>
      );
      break;
    case 'confirm': {
      const v = vehicleFromSelection(pack, state);
      const source = pack.sources[0];
      body = v ? (
        <>
          <AppText variant="subtitle" accessibilityRole="header">
            {s.steps.confirm}
          </AppText>
          <Card glow testID="setup-confirm">
            <View style={styles.row}>
              <BrandMark name={v.make} logo={p.make?.logo ?? null} size={56} />
              <View style={styles.flex}>
                <AppText variant="subtitle">{vehicleName(v)}</AppText>
                {v.version ? <AppText color={colors.textSecondary}>{v.version}</AppText> : null}
              </View>
            </View>
            <Spec label={s.specEngine} value={v.engine || null} />
            <Spec
              label={s.specTransmission}
              value={
                gearboxLabel(p.version?.gearbox, s.gearbox, s.gears) ??
                (v.transmission ? copy.vehicle.transmissions[v.transmission] : null)
              }
            />
            <Spec label={s.specFuel} value={v.fuel ? copy.vehicle.fuels[v.fuel] : null} />
          </Card>
          {source ? (
            <AppText variant="caption" color={colors.textSecondary} testID="setup-source">
              {s.sourceLine(source.name, source.retrievedAt)} {s.yearSource}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {s.noObdClaim} {s.completeLater}
          </AppText>
          {saveError || full ? (
            <AppText accessibilityRole="alert" color={colors.accent} testID="setup-error">
              {saveError ?? s.full(MAX_CARS)}
            </AppText>
          ) : null}
          <Button
            label={welcome ? s.saveAndOpen : s.save}
            icon="checkmark-circle-outline"
            disabled={full}
            onPress={() => setSaveError(save(v))}
            testID="setup-save"
          />
          {notFound}
        </>
      ) : (
        // A escolha sumiu do catálogo (pacote atualizado no meio): recomeça pela marca.
        <Button label={s.back} onPress={() => setState(afterWelcome(pack))} />
      );
      break;
    }
    case 'manual': {
      // Editando: começa com os dados do carro; senão, com o que já foi escolhido no catálogo.
      const seed = editCar ?? manualSeed(pack, state);
      body = (
        <>
          <AppText variant="subtitle" accessibilityRole="header">
            {s.steps.manual}
          </AppText>
          {!pack.makes.length ? (
            <AppText color={colors.textSecondary} testID="setup-empty-catalog">
              {s.emptyCatalog}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.vehicle.intro}
          </AppText>
          <VehicleForm
            initial={seed}
            onSave={save}
            onCancel={back}
            saveLabel={welcome ? s.saveAndOpen : s.save}
            cancelLabel={s.back}
          />
        </>
      );
      break;
    }
  }

  return (
    <Screen
      title={title}
      {...(state.step === 'welcome' ? {} : { onBack: back })}
      testID="vehicle-setup"
    >
      {progressIndex >= 0 ? (
        <StepProgress step={progressIndex + 1} total={PROGRESS_STEPS.length} />
      ) : null}
      <Appear key={state.step} style={styles.body}>
        {body}
      </Appear>
    </Screen>
  );
}

function Spec({ label, value }: { label: string; value: string | null }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.spec}>
      <AppText color={colors.textSecondary}>{label}</AppText>
      <AppText
        variant={value ? 'bodyStrong' : 'body'}
        color={value ? colors.text : colors.textSecondary}
        style={styles.specValue}
      >
        {value ?? copy.vehicleSetup.notInformed}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  body: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  spec: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  specValue: { flexShrink: 1, textAlign: 'right' },
}));
