import type { DiagnosticResult } from '@carcheck/obd-core';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { isCleanCheck } from '@/obd/cleanCheck';
import {
  AppText,
  BrandMark,
  Button,
  Card,
  NavRow,
  Screen,
  StatTile,
} from '@/design-system/components';
import { formatShortWhen, nowMs } from '@/design-system/format';
import { Appear, ScalePressable } from '@/design-system/motion';
import { readingParts } from '@/design-system/readingParts';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, touch } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';
import { getGarage, useVehicle } from '@/vehicle/vehicle';

import type { AnalysisTab } from '../analysis/analysis';
import { AutoConnectCard } from '../autoConnect/AutoConnectCard';
import { lastCheckPill } from '../garage/VehicleHero';
import { batteryCard, coolingCard, voltageOf, type SystemCard } from '../result/DiagnosticOverview';
import { SettingsButton } from '../settings/SettingsButton';
import { HeaderIcons } from '../shared/HeaderIcons';
import { useScreenActive } from '../xray/useScreenActive';
import { ResourceGrid } from '../resources/ResourceGrid';
import { HomeDial } from './HomeDial';
import { HOME_FEATURES } from './homeFeatures';

/**
 * Quantos códigos a última verificação achou. Zero só quando a verificação terminou completa
 * sem códigos: ausência de resposta não é ausência de falha (fica "—").
 */
export function faultCount(result: DiagnosticResult | null): string {
  if (!result) return '—';
  if (result.dtcs.length > 0) return String(result.dtcs.length);
  return isCleanCheck(result) ? '0' : '—';
}

const chipOf = (card: SystemCard) => ({ label: card.chip, tone: card.tone });

/**
 * Início: o carro no anel abre o Raio-X, os 3 números da última verificação abrem a análise, o
 * "Verificar" é o único botão principal (inteiro na tela sem rolar) e as funções vêm numa grade
 * de 3. Os números são sempre da última verificação
 * salva, nunca apresentados como "ao vivo". Os alertas ficam no sino.
 */
export function HomeScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const { entries: allEntries } = useHistory();
  const vehicle = useVehicle();
  const checkCars = useCheckCars();
  // Última verificação do carro em uso (ou antiga, sem carro marcado).
  const entries = entriesForCar(allEntries, vehicle?.id ?? null, checkCars);
  const { connection } = state;
  const last = entries[0] ?? null;
  const lastResult = last?.result ?? null;
  const connected = connection.step === 'READY';
  const h = copy.home;
  const { width, height, fontScale } = useWindowDimensions();
  // O carro cede altura para o "Verificar" caber acima das abas em telas baixas e com letra
  // grande (o texto cresce, o carro encolhe na mesma proporção).
  // Marca à esquerda, ícones à direita (IA, sino, ajustes): a letra da marca sai da largura que
  // sobra (Michroma ~11,5 em para "RaioX Motor") e ela nunca passa por baixo do sino.
  const brandSize = Math.min(
    18,
    (Math.min(width, 640) - 2 * (spacing.md + 4) - 3 * touch.minSize - 30 - 2 * spacing.sm) /
      (11.5 * fontScale),
  );
  const dial = Math.round(
    Math.min(width - 2 * spacing.md, (height * 0.36) / Math.max(1, fontScale), 300),
  );
  const active = useScreenActive();

  // Boas-vindas e cadastro só no primeiro acesso sem carro; depois, abre no último carro usado.
  const [needsSetup] = useState(
    () => preferences().get('onboarding.done') !== '1' && getGarage().cars.length === 0,
  );

  const startCheck = () => {
    if (state.purchaseInspection) {
      router.push('/comprar');
      return;
    }
    if (connected) {
      service.runDiagnostic();
      router.push('/diagnostico');
    } else {
      router.push('/conexao');
    }
  };

  if (needsSetup) return <Redirect href="/boas-vindas" />;

  const coolant = readingParts(lastResult?.readings.COOLANT_TEMP, h.celsius);
  const volts = lastResult ? voltageOf(lastResult) : undefined;
  const voltage = readingParts(volts, h.volts);
  const faults = faultCount(lastResult);
  const analyse = (foco: AnalysisTab) => router.push({ pathname: '/analise', params: { foco } });
  const pill = lastCheckPill(lastResult);
  const name = vehicle
    ? [vehicle.make, vehicle.model, vehicle.year ? String(vehicle.year) : '']
        .filter(Boolean)
        .join(' ')
    : h.noCar;
  const statusColor =
    pill.tone === 'neutral' ? colors.textSecondary : statusPalette[pill.tone].foreground;
  const statusText = lastResult
    ? h.statusLine(pill.label, formatShortWhen(lastResult.finishedAt, nowMs()))
    : h.lastCheckEmpty;

  return (
    <Screen origin={state.origin} inTabs testID="home-screen">
      <Appear index={0} style={styles.topBar}>
        <View style={styles.brandRow}>
          <BrandMark size={24} ink={colors.text} />
          <AppText
            variant="title"
            accessibilityRole="header"
            style={[styles.brand, { fontSize: brandSize, lineHeight: Math.round(brandSize * 1.4) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {copy.common.appName}
          </AppText>
        </View>
        <HeaderIcons testID="home-ai-analyze" />
        <SettingsButton testID="home-settings" />
      </Appear>

      <Appear index={1} style={styles.hero}>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={h.openXrayLabel}
          onPress={() => router.push('/raio-x')}
          pressedScale={0.98}
          testID="home-hero-xray"
        >
          <HomeDial size={dial} active={active} />
        </ScalePressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={vehicle ? copy.vehicleHero.open(name) : copy.vehicleHero.empty}
          onPress={() => router.navigate('/garagem')}
          testID="home-vehicle"
          style={styles.car}
        >
          <AppText variant="subtitle" style={styles.center} numberOfLines={1}>
            {name}
          </AppText>
          <View style={styles.statusRow} testID="vehicle-hero-status">
            <View style={[styles.dot, { backgroundColor: statusColor }]} />
            <AppText variant="caption" color={statusColor} style={styles.statusText}>
              {statusText}
            </AppText>
          </View>
        </Pressable>
      </Appear>

      <Appear index={2}>
        <View style={styles.row} testID="home-summary">
          <StatTile
            icon="thermometer-outline"
            label={h.engine}
            value={coolant.value}
            unit={coolant.unit}
            dim={!coolant.available || coolant.stale}
            chip={chipOf(coolingCard(lastResult?.readings.COOLANT_TEMP))}
            onPress={() => analyse('engine')}
            testID="home-coolant"
          />
          <StatTile
            icon="flash-outline"
            label={h.battery}
            value={voltage.value}
            unit={voltage.unit === 'V' ? h.volts : voltage.unit}
            dim={!voltage.available || voltage.stale}
            chip={chipOf(batteryCard(volts))}
            onPress={() => analyse('battery')}
            testID="home-voltage"
          />
          <StatTile
            icon="alert-circle-outline"
            label={h.faults}
            value={faults}
            unit={h.faultsUnit}
            chip={
              faults === '—'
                ? { label: h.faultsChip.unknown, tone: 'neutral' }
                : faults === '0'
                  ? { label: h.faultsChip.none, tone: 'ok' }
                  : { label: h.faultsChip.some, tone: 'attention' }
            }
            onPress={() => analyse('faults')}
            testID="home-faults"
          />
        </View>
      </Appear>

      {state.purchaseInspection ? (
        <Card>
          <AppText variant="bodyStrong">{copy.purchase.inspectionAlert}</AppText>
          <Button
            label={copy.purchase.endInspection}
            variant="secondary"
            onPress={() => service.disconnect()}
            testID="home-end-purchase"
          />
        </Card>
      ) : null}

      <Appear index={2}>
        <Button label={h.checkCar} onPress={startCheck} testID="home-check" icon="scan" />
      </Appear>

      <AutoConnectCard />

      <Appear index={3}>
        <Card>
          <NavRow
            icon="analytics-outline"
            title={copy.expanded.title}
            subtitle={copy.expanded.subtitle}
            onPress={() => router.push('/diagnostico-expandido')}
            testID="home-expanded"
          />
        </Card>
      </Appear>

      <Appear index={3} style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="section" accessibilityRole="header" style={styles.flex}>
            {h.whatYouCanDo}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={h.seeAllLabel}
            onPress={() => router.push('/recursos')}
            hitSlop={10}
            style={styles.link}
            testID="home-see-all"
          >
            <AppText variant="bodyStrong" color={colors.accent}>
              {h.seeAll}
            </AppText>
          </Pressable>
        </View>
        <ResourceGrid items={HOME_FEATURES} testIDPrefix="home" />
      </Appear>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  brand: { letterSpacing: 1, flexShrink: 1 },
  hero: { alignItems: 'center', marginTop: -spacing.sm },
  car: {
    alignItems: 'center',
    gap: 2,
    marginTop: spacing.xs,
    minHeight: touch.minSize,
    justifyContent: 'center',
  },
  center: { textAlign: 'center', fontWeight: '700', fontSize: 19 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { flexShrink: 1, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm + 2 },
  section: { gap: spacing.sm + 2 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  flex: { flex: 1 },
  link: { minHeight: touch.minSize, justifyContent: 'center' },
}));
