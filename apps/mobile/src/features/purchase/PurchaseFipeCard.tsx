import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, TextField } from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { OptionList } from '@/features/vehicleSetup/OptionList';
import { gatewayUrl, queryMarketPrices, type MarketPriceRequest } from '@/intelligence/client';
import {
  comparePrice,
  formatBrlMinor,
  parseFipeOptions,
  parseFipeReference,
  referenceFreshness,
  type FipeBinding,
  type FipeOption,
  type FipeReference,
} from './marketPrice';

const p = copy.purchase;
type Stage = 'references' | 'brands' | 'models' | 'years';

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
  const enabled = process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED === '1' && !!gatewayUrl();
  const storeAllowed = process.env.EXPO_PUBLIC_CARCHECK_FIPE_STORE_AUTHORIZED === '1';
  const [token, setToken] = useState('');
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
  const difference = price !== null && displayed ? comparePrice(price, displayed.valueMinor) : null;
  const mismatch = quote !== null && year !== null && quote.modelYear !== year;

  async function load(request: MarketPriceRequest, next: Stage | null) {
    if (!enabled || !token.trim() || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const result = await queryMarketPrices(token.trim(), request, controller.signal);
      if (controller.signal.aborted) return;
      if (request.action === 'selection') {
        const data = parseFipeReference(result);
        if (
          !data ||
          data.yearId !== request.yearId ||
          data.referenceId !== request.reference ||
          data.referenceMonth.trim().toLowerCase() !== referenceLabel.trim().toLowerCase()
        )
          throw new Error('INVALID');
        setQuote(data);
        setStage(null);
      } else {
        const data = parseFipeOptions(result);
        if (!data) throw new Error('INVALID');
        setOptions(data);
        setStage(next);
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(
          error instanceof Error && error.message === 'LIMIT'
            ? copy.ai.intelligence.quota
            : p.fipeError,
        );
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  function select(code: string) {
    if (busy) return;
    if (stage === 'references') {
      setReference(code);
      setReferenceLabel(options.find((item) => item.code === code)?.name ?? '');
      void load({ action: 'brands', reference: code }, 'brands');
    } else if (stage === 'brands') {
      setBrand(code);
      void load({ action: 'models', reference, brandId: code }, 'models');
    } else if (stage === 'models') {
      setModel(code);
      void load({ action: 'years', reference, brandId: brand, modelId: code }, 'years');
    } else if (stage === 'years') {
      void load(
        { action: 'selection', reference, brandId: brand, modelId: model, yearId: code },
        null,
      );
    }
  }

  return (
    <Card testID="purchase-fipe">
      <AppText variant="subtitle">{p.fipeTitle}</AppText>
      {price !== null ? (
        <AppText variant="bodyStrong">{p.declaredPrice(formatBrlMinor(price))}</AppText>
      ) : null}
      {displayed ? (
        <View>
          <AppText variant="title">{formatBrlMinor(displayed.valueMinor)}</AppText>
          <AppText>
            {displayed.description} · {displayed.modelYear} · {displayed.fuel}
          </AppText>
          <AppText>
            {p.fipeCode(displayed.fipeCode)} · {displayed.referenceMonth}
          </AppText>
          <AppText variant="caption">
            {p.fipeSource} · {p.fipeLast} {formatDateTime(displayed.retrievedAt)}
          </AppText>
          {freshness === 'OLDER' ? (
            <AppText>{p.fipeStale}</AppText>
          ) : freshness === 'UNKNOWN' ? (
            <AppText>{p.fipeCompetenceUnknown}</AppText>
          ) : null}
          {difference ? (
            <AppText>
              {p.fipeRelative[difference.relative]} ·{' '}
              {p.fipeDifference(
                formatBrlMinor(difference.differenceMinor),
                `${difference.differencePercent.toFixed(2).replace('.', ',')}%`,
              )}
            </AppText>
          ) : null}
        </View>
      ) : null}
      {enabled ? (
        <>
          <TextField
            label={copy.ai.intelligence.accessCode}
            hint={copy.ai.intelligence.accessHint}
            secureTextEntry
            value={token}
            onChangeText={(value) => setToken(value)}
            autoCapitalize="none"
          />
          <Button
            label={busy ? copy.ai.intelligence.processing : p.fipeSearch}
            disabled={busy || !token.trim()}
            onPress={() => {
              setQuote(null);
              void load({ action: 'references' }, 'references');
            }}
          />
          {stage ? (
            <OptionList
              key={stage}
              options={options.map((item) => ({ id: item.code, label: item.name }))}
              {...(stage === 'references' ? { searchLabel: p.fipeReference } : {})}
              onSelect={select}
              testID={`fipe-${stage}`}
            />
          ) : null}
          {quote && mismatch ? <AppText>{p.fipeYearMismatch}</AppText> : null}
          {quote && !storeAllowed ? <AppText>{p.fipeNoStorage}</AppText> : null}
          {quote && storeAllowed && onBind ? (
            <Button
              label={p.fipeConfirm}
              disabled={mismatch}
              onPress={() =>
                onBind({ reference: quote, brandId: brand, modelId: model, verifiedAt: nowMs() })
              }
            />
          ) : null}
          {message ? <AppText accessibilityLiveRegion="polite">{message}</AppText> : null}
        </>
      ) : (
        <AppText>{p.fipeUnavailable}</AppText>
      )}
      <AppText variant="caption">{p.fipeLimit}</AppText>
      <Button
        label={p.officialFipe}
        variant={enabled ? 'secondary' : 'primary'}
        onPress={() => void Linking.openURL('https://fipe.org.br/pt-br/indices/veiculos')}
      />
    </Card>
  );
}
