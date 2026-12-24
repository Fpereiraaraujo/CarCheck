import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ListRow, MoneyField, RowList } from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { AccessCodeField } from '@/features/shared/AccessCodeField';
import { OptionList } from '@/features/vehicleSetup/OptionList';
import {
  forgetAccessCode,
  rememberAccessCode,
  useSavedAccessCode,
} from '@/intelligence/accessCode';
import { gatewayUrl, queryMarketPrices, type MarketPriceRequest } from '@/intelligence/client';
import {
  formatBrlMinor,
  parseBrlMinor,
  parseFipeOptions,
  parseFipeReference,
  referenceFreshness,
  yearLabel,
  type FipeBinding,
  type FipeOption,
  type FipeReference,
} from './marketPrice';
import { PriceDifference } from './PurchaseParts';

const p = copy.purchase;
type Ask = (request: MarketPriceRequest) => Promise<unknown>;
type Stage = 'brands' | 'models' | 'years';

/** A cotação online só aparece em builds explicitamente habilitadas. */
export function PurchaseFipeCard({
  price,
  year,
  binding,
  onBind,
}: {
  price: number | null;
  year: number | null;
  binding: FipeBinding | null;
  onBind?: (binding: FipeBinding) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const enabled = process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED === '1' && !!gatewayUrl();
  const storeAllowed = process.env.EXPO_PUBLIC_CARCHECK_FIPE_STORE_AUTHORIZED === '1';
  const [typed, setTyped] = useState('');
  const token = useSavedAccessCode() || typed.trim();
  const [stage, setStage] = useState<Stage | null>(null);
  const [options, setOptions] = useState<FipeOption[]>([]);
  const [reference, setReference] = useState('');
  const [referenceLabel, setReferenceLabel] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [quote, setQuote] = useState<FipeReference | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const displayed = quote ?? binding?.reference ?? null;
  const freshness = displayed ? referenceFreshness(displayed.referenceMonth, nowMs()) : null;
  const mismatch = quote !== null && year !== null && quote.modelYear !== year;

  /** Uma consulta por vez; o servidor guarda o que já buscou, então voltar um passo não gasta. */
  async function run(task: (ask: Ask) => Promise<void>) {
    if (!enabled || !token || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      await task(async (request) => {
        const result = await queryMarketPrices(token, request, controller.signal);
        if (controller.signal.aborted) throw new Error('ABORTED');
        rememberAccessCode(token);
        return result;
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'UNAUTHORIZED') forgetAccessCode();
      setMessage(
        code === 'LIMIT'
          ? p.fipeQuota
          : code === 'UNAUTHORIZED'
            ? copy.ai.intelligence.badCode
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

  /** Sempre a tabela mais recente: a primeira da lista do fornecedor. */
  const start = () =>
    run(async (ask) => {
      setQuote(null);
      setStage(null);
      const latest = (await list(ask, { action: 'references' }))[0]!;
      const brands = await list(ask, { action: 'brands', reference: latest.code });
      setReference(latest.code);
      setReferenceLabel(latest.name);
      setOptions(brands);
      setStage('brands');
    });

  const select = (code: string) =>
    run(async (ask) => {
      if (stage === 'brands') {
        const models = await list(ask, { action: 'models', reference, brandId: code });
        setBrand(code);
        setOptions(models);
        setStage('models');
      } else if (stage === 'models') {
        const years = await list(ask, {
          action: 'years',
          reference,
          brandId: brand,
          modelId: code,
        });
        setModel(code);
        setOptions(years);
        setStage('years');
      } else if (stage === 'years') {
        const data = parseFipeReference(
          await ask({
            action: 'selection',
            reference,
            brandId: brand,
            modelId: model,
            yearId: code,
          }),
        );
        if (
          !data ||
          data.yearId !== code ||
          data.referenceId !== reference ||
          data.referenceMonth.trim().toLowerCase() !== referenceLabel.trim().toLowerCase()
        )
          throw new Error('INVALID');
        setQuote(data);
        setStage(null);
      }
    });

  const back = () =>
    run(async (ask) => {
      const previous: Stage = stage === 'years' ? 'models' : 'brands';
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
      {enabled || displayed ? (
        <Card>
          <AppText variant="subtitle">{p.fipeTitle}</AppText>
          {displayed ? (
            <View style={styles.quote}>
              <AppText variant="display">{formatBrlMinor(displayed.valueMinor)}</AppText>
              <AppText>
                {displayed.description} · {yearLabel(displayed.modelYear)} · {displayed.fuel}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {p.fipeCode(displayed.fipeCode)} · {displayed.referenceMonth}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {p.fipeSource} · {p.fipeLast} {formatDateTime(displayed.retrievedAt)}
              </AppText>
              {freshness === 'OLDER' ? (
                <AppText>{p.fipeStale}</AppText>
              ) : freshness === 'UNKNOWN' ? (
                <AppText>{p.fipeCompetenceUnknown}</AppText>
              ) : null}
              {price !== null ? (
                <PriceDifference asking={price} reference={displayed.valueMinor} />
              ) : null}
            </View>
          ) : null}
          {enabled ? (
            <>
              <AccessCodeField value={typed} onChange={setTyped} />
              <Button
                label={busy ? p.fipeLoading : displayed || stage ? p.fipeAgain : p.fipeSearch}
                variant={stage ? 'ghost' : 'primary'}
                disabled={busy || !token}
                onPress={() => void start()}
                testID="fipe-search"
              />
              {stage ? (
                <>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {p.fipeMonth(referenceLabel)}
                  </AppText>
                  {stage !== 'brands' ? (
                    <Button
                      label={p.fipeBack}
                      variant="ghost"
                      disabled={busy}
                      onPress={() => void back()}
                      testID="fipe-back"
                    />
                  ) : null}
                  <OptionList
                    key={`${stage}:${brand}:${model}`}
                    options={options.map((item) => ({
                      id: item.code,
                      label: yearLabel(item.name),
                    }))}
                    searchLabel={p.fipeStage[stage]}
                    onSelect={(code) => void select(code)}
                    testID={`fipe-${stage}`}
                  />
                </>
              ) : null}
              {quote && mismatch ? <AppText>{p.fipeYearMismatch}</AppText> : null}
              {quote && !storeAllowed ? <AppText>{p.fipeNoStorage}</AppText> : null}
              {quote && storeAllowed && onBind ? (
                <Button
                  label={p.fipeConfirm}
                  disabled={mismatch}
                  onPress={() =>
                    onBind({
                      reference: quote,
                      brandId: brand,
                      modelId: model,
                      verifiedAt: nowMs(),
                    })
                  }
                />
              ) : null}
              {message ? <AppText accessibilityLiveRegion="polite">{message}</AppText> : null}
            </>
          ) : null}
        </Card>
      ) : null}
      <RowList>
        <ListRow
          icon="search-outline"
          title={p.officialFipe}
          subtitle={p.officialFipeHint}
          trailing="open-outline"
          onPress={() => void Linking.openURL('https://fipe.org.br/pt-br/indices/veiculos')}
        />
      </RowList>
      <AppText variant="caption" color={colors.textSecondary}>
        {p.fipeLimit}
      </AppText>
    </View>
  );
}

/** Ao sair do campo, 39900 vira 39.900. */
function tidy(value: string, onChange: (value: string) => void) {
  const minor = parseBrlMinor(value);
  if (typeof minor === 'number')
    onChange(formatBrlMinor(minor).replace('R$ ', '').replace(/,00$/, ''));
}

/** Preço pedido e valor FIPE digitados, com a diferença desenhada na régua. */
export function FipeOffer({
  asking,
  onAsking,
  askingTestID,
  reference,
  onReference,
}: {
  asking: string;
  onAsking: (value: string) => void;
  askingTestID: string;
  reference: string;
  onReference: (value: string) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const price = parseBrlMinor(asking);
  const base = parseBrlMinor(reference);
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
        <View style={styles.divider} />
        <MoneyField
          label={p.referenceShort}
          value={reference}
          onChange={onReference}
          onBlur={() => tidy(reference, onReference)}
          testID="fipe-manual"
        />
      </View>
      {error ? (
        <AppText color={statusPalette.serious.foreground} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : (
        <AppText variant="caption" color={colors.textSecondary}>
          {p.priceHint}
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
