import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  ListRow,
  MoneyField,
  RowList,
  TextField,
} from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { OptionList } from '@/features/vehicleSetup/OptionList';
import {
  gatewayUrl,
  lookupPlateFipe,
  plateLookupReady,
  queryMarketPrices,
  type MarketPriceRequest,
} from '@/intelligence/client';
import { differsFrom, findBrand, modelQuery, type KnownCar } from './fipeCar';
import {
  formatBrlMinor,
  parseBrlMinor,
  parseFipeOptions,
  parseFipeReference,
  parsePlateMatch,
  referenceFreshness,
  yearLabel,
  type FipeOption,
  type FipeReference,
  type PlateMatch,
} from './marketPrice';
import { normalizePlate, validPlate } from './purchaseDraft';
import { PriceDifference } from './PurchaseParts';

const p = copy.purchase;
type Ask = (request: MarketPriceRequest) => Promise<unknown>;
type Stage = 'brands' | 'models' | 'years';
/** A busca por placa soma até quatro pedidos em seguida; cortar cedo gasta a consulta à toa. */
const TIMEOUT_MS = 40_000;

/** A cotação online só aparece em builds explicitamente habilitadas. */
export const fipeLookupEnabled = () =>
  process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED === '1' && !!gatewayUrl();

export interface FoundQuote {
  reference: FipeReference;
  brandId: string | null;
  modelId: string | null;
}

/**
 * Procura o valor na tabela: pelo carro que o app já conhece, pela placa ou por marca e modelo.
 * Quem escolhe a versão é a pessoa; o valor achado vai direto para a comparação de preço.
 */
export function FipeFinder({
  car,
  mustMatch = false,
  plate: knownPlate = '',
  onPlate,
  onFound,
  children,
}: {
  /** Carro da garagem ou candidato do laudo, para já abrir na lista certa. */
  car: KnownCar | null;
  /** No laudo, valor de outro carro só entra se a pessoa confirmar. */
  mustMatch?: boolean;
  /** Placa já digitada no roteiro de compra. */
  plate?: string;
  onPlate?: (plate: string) => void;
  /** `replace`: a pessoa confirmou que os dados do carro devem seguir a tabela. */
  onFound: (quote: FoundQuote, replace: boolean) => void;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const enabled = fipeLookupEnabled();
  const [stage, setStage] = useState<Stage | null>(null);
  const [options, setOptions] = useState<FipeOption[]>([]);
  const [reference, setReference] = useState('');
  const [referenceLabel, setReferenceLabel] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [search, setSearch] = useState('');
  /** Ano do carro conhecido, quando a busca começou por ele. */
  const [year, setYear] = useState<number | null>(null);
  const [plate, setPlate] = useState(knownPlate);
  /** Carro achado pela placa, com a versão escolhida quando há mais de um combustível. */
  const [match, setMatch] = useState<{ car: PlateMatch; fipeCode?: string } | null>(null);
  /** Valor de um carro que não bate com o informado: espera a pessoa decidir. */
  const [other, setOther] = useState<FoundQuote | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const [plateReady, setPlateReady] = useState(false);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void plateLookupReady(controller.signal).then((ready) => {
      if (!controller.signal.aborted) setPlateReady(ready);
    });
    return () => controller.abort();
  }, [enabled]);
  const known = car && car.make && car.model ? car : null;

  const reset = () => {
    setStage(null);
    setMatch(null);
    setOther(null);
  };
  const found = (quote: FoundQuote) => {
    reset();
    if (mustMatch && car && differsFrom(quote.reference, car)) setOther(quote);
    else onFound(quote, false);
  };

  /** Uma consulta por vez; o servidor guarda o que já buscou, então voltar um passo não gasta. */
  async function run(task: (ask: Ask, signal: AbortSignal) => Promise<void>) {
    if (!enabled || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      await task(async (request) => {
        const result = await queryMarketPrices(request, controller.signal);
        if (controller.signal.aborted) throw new Error('ABORTED');
        return result;
      }, controller.signal);
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setMessage(
        code in p.fipePlateErrors
          ? p.fipePlateErrors[code as keyof typeof p.fipePlateErrors]
          : code === 'LIMIT'
            ? p.fipeQuota
            : p.fipeError,
      );
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  async function list(ask: Ask, request: MarketPriceRequest): Promise<FipeOption[]> {
    const data = parseFipeOptions(await ask(request));
    if (!data?.length) throw new Error('INVALID');
    return data;
  }

  /** A placa diz a versão; o preço e o mês vêm da mesma tabela da busca por marca. */
  async function priceByCode(ask: Ask, car: PlateMatch, fipeCode: string, yearId?: string) {
    const latest = (await list(ask, { action: 'references' }))[0]!;
    setReferenceLabel(latest.name);
    let chosen = yearId;
    if (!chosen) {
      const years = (
        await list(ask, { action: 'code-years', reference: latest.code, fipeCode })
      ).filter((y) => y.code.startsWith(`${car.modelYear}-`));
      if (!years.length) throw new Error('PLATE_NO_VERSION');
      if (years.length > 1) {
        setOptions(years);
        setMatch({ car, fipeCode });
        return;
      }
      chosen = years[0]!.code;
    }
    const data = parseFipeReference(
      await ask({ action: 'code', reference: latest.code, fipeCode, yearId: chosen }),
    );
    if (!data || data.fipeCode !== fipeCode || data.yearId !== chosen) throw new Error('INVALID');
    found({ reference: data, brandId: null, modelId: null });
  }

  const searchPlate = () =>
    run(async (ask, signal) => {
      reset();
      const car = parsePlateMatch(await lookupPlateFipe(normalizePlate(plate), signal));
      if (signal.aborted) return;
      if (!car) throw new Error('PLATE_UNAVAILABLE');
      const only = car.versions[0];
      if (!only) throw new Error('PLATE_NO_VERSION');
      // A escolha fica na tela mesmo se a tabela falhar: repetir a placa gastaria outra consulta.
      setMatch({ car });
      if (car.versions.length === 1) await priceByCode(ask, car, only.fipeCode);
    });

  async function openModels(ask: Ask, table: string, brandId: string, name = '') {
    const models = await list(ask, { action: 'models', reference: table, brandId });
    setBrand(brandId);
    setOptions(models);
    setSearch(modelQuery(models, name));
    setStage('models');
  }

  async function priceBySelection(ask: Ask, modelId: string, yearId: string) {
    const data = parseFipeReference(
      await ask({ action: 'selection', reference, brandId: brand, modelId, yearId }),
    );
    if (
      !data ||
      data.yearId !== yearId ||
      data.referenceId !== reference ||
      data.referenceMonth.trim().toLowerCase() !== referenceLabel.trim().toLowerCase()
    )
      throw new Error('INVALID');
    found({ reference: data, brandId: brand, modelId });
  }

  /** Sempre a tabela mais recente: a primeira da lista do fornecedor. */
  const start = (from: KnownCar | null) =>
    run(async (ask) => {
      reset();
      const latest = (await list(ask, { action: 'references' }))[0]!;
      const brands = await list(ask, { action: 'brands', reference: latest.code });
      setReference(latest.code);
      setReferenceLabel(latest.name);
      setYear(from?.year ?? null);
      const same = from ? findBrand(brands, from.make) : null;
      if (from && same) return openModels(ask, latest.code, same.code, from.model);
      setSearch('');
      setOptions(brands);
      setStage('brands');
    });

  const select = (code: string) =>
    run(async (ask) => {
      if (stage === 'brands') await openModels(ask, reference, code);
      else if (stage === 'models') {
        const years = await list(ask, {
          action: 'years',
          reference,
          brandId: brand,
          modelId: code,
        });
        setModel(code);
        // Um ano-modelo só que bate com o do carro: não precisa perguntar de novo.
        const same = years.filter((y) => year !== null && y.code.startsWith(`${year}-`));
        if (same.length === 1) return priceBySelection(ask, code, same[0]!.code);
        setSearch('');
        setOptions(years);
        setStage('years');
      } else if (stage === 'years') await priceBySelection(ask, model, code);
    });

  const back = () =>
    run(async (ask) => {
      const previous: Stage = stage === 'years' ? 'models' : 'brands';
      setSearch('');
      setOptions(
        await list(
          ask,
          previous === 'models'
            ? { action: 'models', reference, brandId: brand }
            : { action: 'brands', reference },
        ),
      );
      setStage(previous);
    });

  return (
    <View testID="purchase-fipe" style={styles.wrap}>
      {enabled ? (
        <Card>
          {other ? (
            <View style={styles.quote} testID="fipe-other">
              <QuoteLines reference={other.reference} />
              <AppText>{p.fipeOtherCar}</AppText>
              <Button
                label={p.fipeUseOther}
                onPress={() => {
                  setOther(null);
                  onFound(other, true);
                }}
                testID="fipe-use-other"
              />
            </View>
          ) : null}
          {stage ? (
            <>
              <AppText variant="caption" color={colors.textSecondary}>
                {p.fipeMonth(referenceLabel)}
              </AppText>
              <Button
                label={p.fipeBack}
                variant="ghost"
                disabled={busy}
                onPress={() => (stage === 'brands' ? setStage(null) : void back())}
                testID="fipe-back"
              />
              <OptionList
                key={`${stage}:${brand}:${model}`}
                options={options.map((item) => ({ id: item.code, label: yearLabel(item.name) }))}
                searchLabel={p.fipeStage[stage]}
                initialQuery={search}
                onSelect={(code) => void select(code)}
                testID={`fipe-${stage}`}
              />
            </>
          ) : (
            <>
              {known ? (
                <Button
                  label={p.fipeKnownCar([known.model, known.year].filter(Boolean).join(' '))}
                  icon="car-outline"
                  disabled={busy}
                  onPress={() => void start(known)}
                  testID="fipe-known-car"
                />
              ) : null}
              {plateReady ? (
                <>
                  <TextField
                    label={p.fipePlate}
                    value={plate}
                    maxLength={8}
                    autoCapitalize="characters"
                    onChangeText={(text) => {
                      const next = normalizePlate(text);
                      setPlate(next);
                      onPlate?.(next);
                    }}
                    testID="fipe-plate"
                  />
                  <Button
                    label={p.fipePlateSearch}
                    variant={known ? 'secondary' : 'primary'}
                    disabled={busy || !plate || !validPlate(plate)}
                    onPress={() => void searchPlate()}
                    testID="fipe-plate-search"
                  />
                  <AppText variant="caption" color={colors.textSecondary}>
                    {p.fipePlateNote}
                  </AppText>
                </>
              ) : null}
              {match ? (
                <View style={styles.quote} testID="fipe-plate-match">
                  <AppText variant="bodyStrong">
                    {p.fipePlateFound(match.car.description, yearLabel(match.car.modelYear))}
                  </AppText>
                  <AppText>{match.fipeCode ? p.fipePlatePickFuel : p.fipePlatePick}</AppText>
                  <RowList>
                    {match.fipeCode
                      ? options.map((y) => (
                          <ListRow
                            icon="water-outline"
                            key={y.code}
                            title={yearLabel(y.name)}
                            disabled={busy}
                            onPress={() =>
                              void run((ask) =>
                                priceByCode(ask, match.car, match.fipeCode ?? '', y.code),
                              )
                            }
                            testID={`fipe-plate-year-${y.code}`}
                          />
                        ))
                      : match.car.versions.map((v) => (
                          <ListRow
                            icon="car-outline"
                            key={v.fipeCode}
                            title={v.name}
                            subtitle={p.fipeCode(v.fipeCode)}
                            disabled={busy}
                            onPress={() =>
                              void run((ask) => priceByCode(ask, match.car, v.fipeCode))
                            }
                            testID={`fipe-plate-version-${v.fipeCode}`}
                          />
                        ))}
                  </RowList>
                </View>
              ) : null}
              <Button
                label={p.fipeSearch}
                variant={known || plateReady ? 'ghost' : 'primary'}
                disabled={busy}
                onPress={() => void start(null)}
                testID="fipe-search"
              />
            </>
          )}
          {busy || message ? (
            <AppText accessibilityLiveRegion="polite" testID="fipe-message">
              {busy ? p.fipeLoading : message}
            </AppText>
          ) : null}
        </Card>
      ) : null}
      {stage ? null : children}
      <RowList>
        <ListRow
          icon="search-outline"
          title={p.officialFipe}
          subtitle={p.officialFipeHint}
          trailing="open-outline"
          onPress={() => void Linking.openURL('https://fipe.org.br/pt-br/indices/veiculos')}
        />
      </RowList>
    </View>
  );
}

function QuoteLines({ reference }: { reference: FipeReference }) {
  const { colors } = useTheme();
  const freshness = referenceFreshness(reference.referenceMonth, nowMs());
  return (
    <>
      <AppText variant="display">{formatBrlMinor(reference.valueMinor)}</AppText>
      <AppText>
        {reference.description} · {yearLabel(reference.modelYear)} · {reference.fuel}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {p.fipeMonth(reference.referenceMonth)} · {p.fipeCode(reference.fipeCode)}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {p.fipeSource} · {formatDateTime(reference.retrievedAt)}
      </AppText>
      {freshness === 'OLDER' ? (
        <AppText>{p.fipeStale}</AppText>
      ) : freshness === 'UNKNOWN' ? (
        <AppText>{p.fipeCompetenceUnknown}</AppText>
      ) : null}
    </>
  );
}

/** Valor já achado, com o caminho para trocar. */
export function FipeQuote({
  reference,
  note,
  onChange,
}: {
  reference: FipeReference;
  note?: string;
  onChange: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Card testID="fipe-quote">
      <AppText variant="subtitle">{p.fipeTitle}</AppText>
      <View style={styles.quote}>
        <QuoteLines reference={reference} />
      </View>
      {note ? <AppText color={colors.textSecondary}>{note}</AppText> : null}
      <Button label={p.fipeChange} variant="ghost" onPress={onChange} testID="fipe-change" />
    </Card>
  );
}

/** Ao sair do campo, 39900 vira 39.900. */
function tidy(value: string, onChange: (value: string) => void) {
  const minor = parseBrlMinor(value);
  if (typeof minor === 'number')
    onChange(formatBrlMinor(minor).replace('R$ ', '').replace(/,00$/, ''));
}

/** Preço pedido contra a FIPE, achada pelo app ou digitada, com a diferença desenhada na régua. */
export function FipeOffer({
  asking,
  onAsking,
  askingTestID,
  quoted,
  reference,
  onReference,
  note = p.priceHint,
}: {
  asking: string;
  onAsking: (value: string) => void;
  askingTestID: string;
  /** Valor achado na tabela, em centavos. Com ele, o campo digitado some. */
  quoted: number | null;
  reference: string;
  onReference: (value: string) => void;
  /** Aviso com o valor digitado. */
  note?: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const price = parseBrlMinor(asking);
  const base = quoted ?? parseBrlMinor(reference);
  const error =
    price === 'INVALID' || base === 'INVALID'
      ? p.badPrice
      : price === 0 || base === 0
        ? p.positivePrice
        : null;
  return (
    <View style={styles.wrap}>
      <PriceDifference
        asking={typeof price === 'number' ? price : null}
        reference={typeof base === 'number' ? base : null}
        empty={quoted === null ? p.priceEmpty : p.askingEmpty}
        testID="fipe-difference"
      />
      <View style={styles.fields}>
        <MoneyField
          label={p.askingShort}
          value={asking}
          onChange={onAsking}
          onBlur={() => tidy(asking, onAsking)}
          testID={askingTestID}
        />
        {quoted === null ? (
          <>
            <View style={styles.divider} />
            <MoneyField
              label={p.referenceShort}
              value={reference}
              onChange={onReference}
              onBlur={() => tidy(reference, onReference)}
              testID="fipe-manual"
            />
          </>
        ) : null}
      </View>
      {error ? (
        <AppText color={statusPalette.serious.foreground} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : (
        <AppText variant="caption" color={colors.textSecondary}>
          {quoted === null ? (base === null ? p.priceHint : note) : p.fipeLimit}
        </AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrap: { gap: spacing.md },
  quote: { gap: spacing.xs },
  fields: { borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' },
  divider: { height: 1, marginHorizontal: spacing.md + 4, backgroundColor: colors.border },
}));
