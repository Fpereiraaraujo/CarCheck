import type { DiagnosticResult } from '@carcheck/obd-core';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, BrandMark, Button, Card, NavRow, Screen } from '@/design-system/components';
import { formatShortWhen, nowMs } from '@/design-system/format';
import { Appear, ScalePressable } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, touch } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';
import { useCarNow } from '@/vehicle/useCarNow';
import { getGarage, useVehicle } from '@/vehicle/vehicle';

import type { AnalysisTab } from '../analysis/analysis';
import { AutoConnectCard } from '../autoConnect/AutoConnectCard';
import { lastCheckPill } from '../garage/VehicleHero';
import { dueSoon } from '../garage/carNowText';
import {
  batteryCard,
  coolingCard,
  systemCards,
  type SystemCard,
} from '../result/DiagnosticOverview';
import { SystemTiles } from '../result/SystemTiles';
import { SettingsButton } from '../settings/SettingsButton';
import { HeaderIcons } from '../shared/HeaderIcons';
import { cardsWithFindings, LEVEL_TONE } from '../xray/findings';
import { useFindings } from '../xray/useFindings';
import { useScreenActive } from '../xray/useScreenActive';
import { ResourceGrid } from '../resources/ResourceGrid';
import { HomeDial } from './HomeDial';
import { Highlights } from './Highlights';
import { HOME_TOOLS } from './homeFeatures';

const TILES: Record<SystemCard['key'], { testID: string; foco?: AnalysisTab }> = {
  engine: { testID: 'home-faults', foco: 'faults' },
  cooling: { testID: 'home-coolant', foco: 'engine' },
  battery: { testID: 'home-voltage', foco: 'battery' },
  emissions: { testID: 'home-emissions' },
};

/** Os 4 sistemas da última verificação. Sem nenhuma, os mesmos blocos com "—" e "Não lido". */
export function homeCards(result: DiagnosticResult | null): SystemCard[] {
  if (result) return systemCards(result);
  const o = copy.result.overview;
  const empty = { detail: o.notRead, short: '—', chip: o.chips.unread, tone: 'neutral' as const };
  return [
    { key: 'engine', icon: 'cog-outline', title: o.engine, ...empty },
    coolingCard(undefined),
    batteryCard(undefined),
    { key: 'emissions', icon: 'leaf-outline', title: o.emissions, ...empty },
  ];
}

/**
 * Início: o carro no anel abre o Raio-X, os 4 sistemas da última verificação abrem a análise e o
 * "Verificar" é o único botão principal (inteiro na tela sem rolar). Embaixo, o que o app tem de
 * melhor em cartões (compra com laudo, FIPE, IA, Raio-X) e as ferramentas à vista, por momento
 * de uso. Os números são sempre da última verificação salva, nunca apresentados como "ao vivo".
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
  const due = dueSoon(useCarNow(vehicle));
  const findings = useFindings(lastResult, lastResult?.origin ?? state.origin);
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
    Math.min(width - 2 * spacing.md, (height * 0.32) / Math.max(1, fontScale), 290),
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

  const analyse = (foco: AnalysisTab) => router.push({ pathname: '/analise', params: { foco } });
  const cards = cardsWithFindings(homeCards(lastResult), findings);
  // Troca vencida já tem a linha própria logo abaixo.
  const points = findings.filter((f) => !f.topic.startsWith('maintenance.'));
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
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={h.openXrayLabel}
          onPress={() => router.push('/raio-x')}
          pressedScale={0.98}
          testID="home-hero-xray"
        >
          <HomeDial size={dial} active={active} />
        </ScalePressable>
      </Appear>

      <Appear index={2}>
        <SystemTiles
          cards={cards}
          idOf={(c) => TILES[c.key].testID}
          onPress={(c) => {
            const { foco } = TILES[c.key];
            if (foco) analyse(foco);
            else router.navigate('/resultado');
          }}
          testID="home-summary"
        />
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

      {points[0] ? (
        <NavRow
          icon="alert-circle-outline"
          tint={statusPalette[LEVEL_TONE[points[0].level]].foreground}
          title={copy.xray.pointsTitle(points.length)}
          subtitle={points.map((f) => f.title).join(' · ')}
          onPress={() =>
            router.push({
              pathname: '/raio-x',
              // O Raio-X escolhe sozinho a última verificação real; a simulada vai pelo id.
              params:
                last && last.result.origin !== 'REAL'
                  ? { modo: 'diagnostic', verificacao: last.id }
                  : { modo: 'diagnostic' },
            })
          }
          testID="home-findings"
        />
      ) : null}

      {due ? (
        <NavRow
          icon={due.icon}
          tint={statusPalette[due.tone].foreground}
          title={due.title}
          subtitle={due.detail}
          onPress={() => router.push(due.href)}
          testID="home-due"
        />
      ) : null}

      <Appear index={3} style={styles.section}>
        <AppText variant="section" accessibilityRole="header">
          {h.highlights.title}
        </AppText>
        <Highlights />
      </Appear>

      {HOME_TOOLS.map((g, i) => (
        <Appear key={g.group} index={4 + i} style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="section" accessibilityRole="header" style={styles.flex}>
              {h.tools[g.group]}
            </AppText>
            {i === 0 ? (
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
            ) : null}
          </View>
          <ResourceGrid items={g.items} testIDPrefix="home" compact />
        </Appear>
      ))}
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
  hero: { alignItems: 'center', marginTop: -spacing.sm, marginBottom: -spacing.md },
  car: {
    alignItems: 'center',
    gap: 2,
    marginBottom: spacing.sm,
    minHeight: touch.minSize,
    justifyContent: 'center',
  },
  center: { textAlign: 'center', fontWeight: '700', fontSize: 19 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { flexShrink: 1, textAlign: 'center' },
  section: { gap: spacing.sm + 2, marginTop: spacing.sm },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  flex: { flex: 1 },
  link: { minHeight: touch.minSize, justifyContent: 'center' },
}));
