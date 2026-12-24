import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  ListRow,
  RowList,
  StatusPill,
  SwitchRow,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import type { StatusTone } from '@/design-system/tokens';
import { AccessCodeField } from '@/features/shared/AccessCodeField';
import {
  forgetAccessCode,
  rememberAccessCode,
  useSavedAccessCode,
} from '@/intelligence/accessCode';
import { historyLookupEnabled, lookupVehicleHistory } from '@/intelligence/client';

import { normalizePlate, validPlate } from './purchaseDraft';
import {
  describeHistoryItem,
  historyItem,
  parseVehicleHistory,
  SHOWN_CATEGORIES,
  type HistoryStatus,
  type VehicleHistory,
} from './vehicleHistory';

const p = copy.purchase;
/** Fornecedor configurado no servidor (ADR 0022). Só aparece no consentimento e na fonte. */
const PROVIDER = 'ZapCar';

const TONE: Record<HistoryStatus, StatusTone> = {
  FOUND: 'serious',
  NO_RECORD_IN_SOURCE: 'ok',
  NOT_INCLUDED: 'neutral',
  UNSUPPORTED: 'neutral',
  UNAVAILABLE: 'attention',
  INCONCLUSIVE: 'attention',
  NOT_REQUESTED: 'neutral',
};

const ERRORS: Record<string, string> = {
  LIMIT: p.historyLimit,
  UNAUTHORIZED: copy.ai.intelligence.badCode,
  NOT_FOUND: p.historyNotFound,
  NO_BALANCE: p.historyNoBalance,
};

/** Histórico documental por placa, pelo servidor CarCheck. Sem servidor, só as fontes oficiais. */
export function PurchaseHistoryCard({
  plate,
  history,
  onResult,
  children,
}: {
  plate: string;
  history: VehicleHistory | null;
  onResult: (history: VehicleHistory) => void;
  /** Campo da placa, no mesmo cartão da consulta. */
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const enabled = historyLookupEnabled();
  const testMode = process.env.EXPO_PUBLIC_CARCHECK_HISTORY_LIVE !== '1';
  const [typed, setTyped] = useState('');
  const token = useSavedAccessCode() || typed.trim();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const plateOk = validPlate(plate);

  async function lookup() {
    if (!enabled || !plateOk || !consent || !token || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage('');
    // O servidor espera até 45 s por fonte; um pouco mais aqui para não cortar a resposta.
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const result = parseVehicleHistory(
        await lookupVehicleHistory(token, normalizePlate(plate), controller.signal),
      );
      if (controller.signal.aborted) return;
      if (!result) throw new Error('INVALID');
      rememberAccessCode(token);
      onResult(result);
      setConsent(false);
    } catch (error) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') forgetAccessCode();
      if (!controller.signal.aborted)
        setMessage(ERRORS[error instanceof Error ? error.message : ''] ?? p.historyError);
      else setMessage(p.historyError);
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  return (
    <Card testID="purchase-documentary">
      <AppText variant="subtitle">{p.historyTitle}</AppText>
      {children}
      {history ? (
        <View testID="purchase-history-result">
          {history.environment === 'test' ? (
            <StatusPill tone="simulated" label={p.historyTestBadge} />
          ) : null}
          {SHOWN_CATEGORIES.map((category) => {
            const item = historyItem(history, category);
            return (
              <View key={category} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <StatusPill tone={TONE[item.status]} label={p.historyStatus[item.status]} />
                <AppText style={{ flex: 1 }}>{describeHistoryItem(item)}</AppText>
              </View>
            );
          })}
          {history.complete ? null : <AppText>{p.historyIncomplete}</AppText>}
          <AppText variant="caption" color={colors.textSecondary}>
            {p.historySource(history.provider, formatDateTime(history.queriedAt))}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {p.historyScope}
          </AppText>
        </View>
      ) : null}
      {enabled ? (
        <>
          {testMode ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {p.historyTestPlates}
            </AppText>
          ) : null}
          {plateOk ? null : <AppText>{p.historyPlateNeeded}</AppText>}
          <AccessCodeField value={typed} onChange={setTyped} />
          <SwitchRow
            label={p.historyConsent(PROVIDER)}
            value={consent}
            onChange={setConsent}
            testID="purchase-history-consent"
          />
          <Button
            label={
              busy
                ? copy.ai.intelligence.processing
                : testMode
                  ? p.historyLookupTest
                  : p.historyLookup
            }
            disabled={busy || !plateOk || !consent || !token}
            onPress={() => void lookup()}
            testID="purchase-history-lookup"
          />
          {message ? <AppText accessibilityLiveRegion="polite">{message}</AppText> : null}
        </>
      ) : (
        <AppText color={colors.textSecondary}>{p.historyDisabled}</AppText>
      )}
    </Card>
  );
}

/** Consultas oficiais gratuitas, fora do app. */
export function OfficialSources() {
  return (
    <RowList>
      <ListRow
        icon="shield-outline"
        title={p.officialTheft}
        subtitle={p.officialTheftHint}
        trailing="open-outline"
        onPress={() => void Linking.openURL('https://www.gov.br/pt-br/servicos/consultar-veiculo')}
      />
      <ListRow
        icon="megaphone-outline"
        title={p.officialRecall}
        subtitle={p.officialRecallHint}
        trailing="open-outline"
        onPress={() =>
          void Linking.openURL(
            'https://www.gov.br/pt-br/servicos/realizar-consulta-sobre-recall-de-veiculos',
          )
        }
      />
    </RowList>
  );
}
