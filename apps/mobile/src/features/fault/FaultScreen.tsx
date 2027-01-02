import { partsForDtc } from '@carcheck/car-xray';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  IconBadge,
  Screen,
  SectionTitle,
  StatusBadge,
  EmptyState,
} from '@/design-system/components';
import { formatDate, formatDateTime } from '@/design-system/format';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { codeTrack } from '@/history/compare';
import { frameOf, useFreezes } from '@/history/freezeLog';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useGarage } from '@/vehicle/vehicle';

import { WorkshopCard } from '../result/ResultCards';
import { useGoBack } from '../shared/navigation';
import { RepairQuoteCard } from './RepairQuoteCard';

function Detail({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.detail} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText color={colors.textSecondary}>{label}</AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

export function FaultScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const router = useRouter();
  const { codigo, verificacao } = useLocalSearchParams<{ codigo: string; verificacao?: string }>();
  const { state } = useObd();
  const { entries } = useHistory();
  const [showTechnical, setShowTechnical] = useState(false);
  const garage = useGarage();
  const checkCars = useCheckCars();
  const freezes = useFreezes();
  const mine = entriesForCar(entries, garage.activeId, checkCars);
  const inSession = state.lastResult?.dtcs.some((d) => d.code === codigo) ? state.lastResult : null;
  // Vindo do histórico, o código é procurado naquela verificação; senão, na última. Um aviso
  // aberto depois de reiniciar o app usa a verificação guardada mais recente com o código.
  const result = verificacao
    ? (entries.find((e) => e.id === verificacao)?.result ?? null)
    : (inSession ??
      mine.find((e) => e.result.dtcs.some((d) => d.code === codigo))?.result ??
      state.lastResult);
  const dtc = result?.dtcs.find((d) => d.code === codigo);

  if (!result || !dtc) {
    return (
      <Screen title={copy.fault.screenTitle} origin={state.origin} onBack={goBack}>
        <EmptyState icon="search-outline" title={copy.fault.notFound} />
      </Screen>
    );
  }

  const explanation = copy.fault.explain(dtc.code);
  // Carro em avaliação de compra não tem trajetória: as verificações guardadas são do carro da pessoa.
  const sameCar =
    result.context?.purchaseRequestAt == null &&
    (result.context?.vehicleId ?? checkCars[result.id] ?? null) === garage.activeId;
  // A foto é de um código só: oferece ler (nesta conexão) ou abrir a que já é deste código.
  const frame = frameOf(result, freezes);
  const showMoment = frame
    ? frame.dtc === dtc.code
    : dtc.states.includes('STORED') &&
      state.lastResult?.id === result.id &&
      state.connection.step === 'READY' &&
      !state.purchaseInspection &&
      result.context?.purchaseRequestAt == null;
  const track = sameCar ? codeTrack(dtc.code, result, mine) : null;
  return (
    <Screen
      title={copy.fault.screenTitle}
      origin={result.origin}
      onBack={goBack}
      testID="fault-screen"
    >
      <View style={styles.hero} testID="fault-meaning">
        <View style={styles.top}>
          <IconBadge
            name="warning-outline"
            size={64}
            color={statusPalette.attention.foreground}
            background={statusPalette.attention.background}
          />
          <View
            style={[styles.codePill, { borderColor: statusPalette.attention.foreground }]}
            accessible
            accessibilityLabel={copy.result.faultCode(dtc.code)}
          >
            <AppText variant="title" color={statusPalette.attention.foreground}>
              {dtc.code}
            </AppText>
          </View>
          {explanation ? (
            <AppText variant="bodyStrong" style={styles.center}>
              {explanation.title}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
            {copy.fault.heading(copy.dtcSystems[dtc.system])}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
            {copy.fault.readAt(formatDateTime(result.finishedAt))}
          </AppText>
          {track ? (
            <AppText style={styles.center} testID="fault-track">
              {track.seen === 1
                ? copy.fault.trackFirst(track.checks)
                : copy.fault.trackSeen(track.seen, track.checks, formatDate(track.firstAt))}
            </AppText>
          ) : null}
        </View>
        {partsForDtc(dtc.code).length ? (
          <Button
            label={copy.xray.seeInCar}
            icon="cube-outline"
            onPress={() =>
              router.push({
                pathname: '/raio-x',
                params: verificacao ? { codigo: dtc.code, verificacao } : { codigo: dtc.code },
              })
            }
            testID="fault-xray"
          />
        ) : null}
        {showMoment ? (
          <Button
            label={copy.moment.open}
            icon="play-circle-outline"
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/momento', params: { verificacao: result.id } })
            }
            testID="fault-moment"
          />
        ) : null}
      </View>

      <Card>
        <SectionTitle icon="information-circle-outline">{copy.fault.meaningTitle}</SectionTitle>
        {explanation ? (
          <>
            <AppText>{explanation.explanation}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {copy.fault.catalogNote}
            </AppText>
          </>
        ) : (
          <AppText color={colors.textSecondary}>
            {copy.fault.isManufacturerSpecific(dtc.code)
              ? copy.fault.manufacturerSpecific
              : copy.fault.noCatalog}
          </AppText>
        )}
      </Card>

      {explanation ? (
        <Card>
          <SectionTitle icon="alert-circle-outline" color={statusPalette.attention.foreground}>
            {copy.fault.causesTitle}
          </SectionTitle>
          <BulletList items={explanation.causes} dotColor={statusPalette.attention.foreground} />
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.fault.causesNote}
          </AppText>
        </Card>
      ) : null}

      <WorkshopCard result={result} codes={[dtc.code]} />

      {dtc.states.map((st) => (
        <Card key={st}>
          <StatusBadge
            tone={st === 'PENDING' ? 'info' : 'attention'}
            label={copy.dtcStates[st].label}
          />
          <AppText>{copy.dtcStates[st].explanation}</AppText>
        </Card>
      ))}

      <Card>
        <SectionTitle icon="construct-outline">{copy.fault.whatToDoTitle}</SectionTitle>
        <BulletList items={copy.fault.whatToDo} />
        <Button
          label={copy.ai.intelligence.explain}
          icon="sparkles-outline"
          variant="secondary"
          onPress={() =>
            result.context?.purchaseRequestAt != null
              ? router.push('/comprar')
              : router.navigate({ pathname: '/ia', params: { foco: `dtc:${dtc.code}` } })
          }
        />
      </Card>

      <RepairQuoteCard key={`${result.id}:${dtc.code}`} />

      <Card>
        <Button
          label={showTechnical ? copy.fault.technicalHide : copy.fault.technicalShow}
          variant="ghost"
          onPress={() => setShowTechnical((v) => !v)}
          testID="toggle-technical"
        />
        {showTechnical ? (
          <View testID="technical-details" style={styles.technical}>
            <AppText variant="bodyStrong" accessibilityRole="header">
              {copy.fault.technicalTitle}
            </AppText>
            <Detail label={copy.fault.technicalCode} value={dtc.code} />
            <Detail
              label={copy.fault.technicalModes}
              value={dtc.states.map((st) => copy.dtcStates[st].label).join(', ')}
            />
            <Detail label={copy.fault.technicalEcu} value={dtc.ecu ?? copy.fault.unknownEcu} />
          </View>
        ) : null}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  hero: { gap: spacing.lg, paddingVertical: spacing.sm },
  top: { alignItems: 'center', gap: spacing.sm },
  center: { textAlign: 'center' },
  codePill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 2,
  },
  technical: { gap: spacing.sm },
  detail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
}));
