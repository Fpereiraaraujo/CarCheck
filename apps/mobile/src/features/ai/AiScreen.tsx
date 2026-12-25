import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { useAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ExpandRow,
  RowList,
  Screen,
} from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';
import { useExpenses } from '@/expenses/expenses';
import { SettingsButton } from '@/features/settings/SettingsButton';
import { AccessCodeField } from '@/features/shared/AccessCodeField';
import { useConfirmDestructive } from '@/design-system/confirm';
import { HeaderIcons } from '@/features/shared/HeaderIcons';
import { useHistory } from '@/history/HistoryProvider';
import { forgetCarChat } from '@/intelligence/chat';
import { buildChatContext } from '@/intelligence/chatContext';
import {
  analyzeLocally,
  focusedPart,
  selectVehicleResults,
  type VehicleContext,
} from '@/intelligence/context';
import { evidenceText } from '@/intelligence/evidenceText';
import { forgetCarAnalysis, useAnalysisHistory } from '@/intelligence/history';
import { carStatus, useMaintenance } from '@/maintenance/maintenance';
import { useObd } from '@/obd/ObdProvider';
import { useSensorLog } from '@/obd/sensorLog';
import { useMoving } from '@/obd/useMoving';
import { useTrips, useTripState } from '@/trip/tripRecorder';
import { useVehicle, vehicleName, type Car } from '@/vehicle/vehicle';

import { ActiveCarChip } from '../vehicleSetup/ActiveCarChip';
import { ChatComposer } from './ChatComposer';
import { AiBubble, ChatThread, Suggestions } from './ChatThread';
import { useChat } from './useChat';

const a = copy.ai.intelligence;

/** Aba da IA: uma conversa por carro da garagem. */
export function AiScreen() {
  const router = useRouter();
  const vehicle = useVehicle();
  if (vehicle) return <CarChat key={vehicle.id} car={vehicle} />;
  return (
    <Screen
      title={copy.ai.title}
      inTabs
      testID="ai-screen"
      headerLeft={<HeaderIcons testID="ai-header-ai" />}
      headerRight={<SettingsButton testID="ai-settings" />}
    >
      <EmptyState icon="sparkles-outline" title={a.noCar} body={a.chat.noCarBody} testID="ai-empty">
        <Button
          label={copy.vehicleSetup.welcomeStart}
          onPress={() => router.push('/veiculo/novo')}
        />
      </EmptyState>
    </Screen>
  );
}

/** Do que a conversa parte quando a pessoa veio de um código, peça, sensor ou alerta. */
function focusOf(
  foco: string | undefined,
  context: VehicleContext,
): { label: string; question: string } | null {
  const c = a.chat;
  if (!foco) return null;
  const part = focusedPart(foco);
  if (part) {
    const name = copy.xray.parts[part].name;
    const codes = [
      ...new Set(context.evidence.filter((e) => e.id.startsWith('dtc:')).map((e) => e.label)),
    ];
    return {
      label: name,
      question: copy.xray.ask.aiQuestion(name.toLowerCase(), codes.join(', ')),
    };
  }
  if (foco.startsWith('dtc:')) {
    const code = foco.slice(4);
    return { label: code, question: c.askCode(code) };
  }
  if (foco.startsWith('sensor:')) {
    const name = context.evidence.find((e) => e.id === foco)?.label;
    return name ? { label: name, question: c.askSensor(name) } : null;
  }
  if (foco.startsWith('alert:')) return { label: c.alert, question: c.askAlert };
  return null;
}

function CarChat({ car }: { car: Car }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { foco } = useLocalSearchParams<{ foco?: string }>();
  const { entries } = useHistory();
  const { state, service } = useObd();
  const trip = useTripState();
  const trips = useTrips(car.id);
  const alerts = useAlertsState();
  const maintenance = useMaintenance();
  const expenses = useExpenses();
  const log = useSensorLog();
  const saved = useAnalysisHistory(car.id);
  const moving = useMoving();
  const confirmDestructive = useConfirmDestructive();
  const restricted = trip.status === 'RUNNING' || moving;
  const connected = state.connection.step === 'READY';
  const context = buildChatContext({
    car,
    result: selectVehicleResults(entries, car.id)[0] ?? null,
    connected,
    focus: foco || undefined,
    alerts: alerts.alerts,
    maintenance: carStatus(maintenance.cars[car.id], car.odometerKm, nowMs()),
    trips,
    expenses,
    log,
    origin: state.origin,
    now: nowMs(),
  });
  const chat = useChat(car.id, context, foco || undefined);
  const focus = focusOf(foco, context);
  // Chegar com outro foco troca a pergunta sugerida no campo, sem enviar.
  const [draft, setDraft] = useState({ foco, text: focus?.question ?? '' });
  if (draft.foco !== foco) setDraft({ foco, text: focus?.question ?? draft.text });

  const ask = (question: string) => {
    if (chat.send(question)) setDraft({ foco, text: '' });
    // Sem código de acesso ainda: a pergunta fica pronta no campo.
    else if (chat.pending === null) setDraft({ foco, text: question });
  };
  const checkCar = () => {
    if (state.purchaseInspection) router.push('/comprar');
    else if (connected) {
      service.runDiagnostic();
      router.push('/diagnostico');
    } else router.push('/conexao');
  };
  const canTalk = chat.url !== null && !restricted;
  const checked = context.checkedAt !== null;

  return (
    <Screen
      title={copy.ai.title}
      inTabs
      testID="ai-screen"
      headerLeft={<HeaderIcons testID="ai-header-ai" />}
      headerRight={<SettingsButton testID="ai-settings" />}
      scrollToEnd={
        chat.messages.length || chat.pending || chat.failed
          ? `${chat.messages.length}:${chat.pending ?? ''}:${chat.failed?.reason ?? ''}`
          : undefined
      }
      footer={
        canTalk ? (
          <>
            {focus ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={a.chat.clearFocus(focus.label)}
                onPress={() => router.setParams({ foco: '' })}
                style={styles.focus}
                testID="ai-focus"
              >
                <AppText variant="caption" numberOfLines={1} style={styles.focusText}>
                  {a.partTitle(focus.label)}
                </AppText>
                <Ionicons name="close" size={16} color={colors.textSecondary} />
              </Pressable>
            ) : null}
            <ChatComposer
              chat={chat}
              value={draft.text}
              onChange={(text) => setDraft({ foco, text })}
              onSend={() => ask(draft.text)}
            />
          </>
        ) : undefined
      }
    >
      <ActiveCarChip car={car} testID="ai-car" />
      <RowList>
        <ExpandRow title={a.chat.knows(vehicleName(car))} testID="ai-knows">
          <KnownData context={context} />
          {chat.messages.length ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {a.consent}
            </AppText>
          ) : null}
          {chat.url && chat.messages.length ? (
            <AccessCodeField value={chat.typed} onChange={chat.setTyped} />
          ) : null}
          {chat.messages.length ? (
            <Button
              label={a.clear}
              variant="ghost"
              disabled={chat.pending !== null}
              onPress={() =>
                confirmDestructive(a.chat.clearTitle, a.chat.clearBody, () => forgetCarChat(car.id))
              }
              testID="ai-clear"
            />
          ) : null}
        </ExpandRow>
        {saved.length ? (
          <ExpandRow title={a.history} testID="ai-saved">
            {saved.map((entry) => (
              <View key={entry.id} style={styles.saved}>
                <AppText variant="bodyStrong">
                  {entry.source === 'AI' ? a.aiSaved : a.localSaved} · {formatDateTime(entry.at)}
                </AppText>
                <AppText numberOfLines={4}>{entry.report}</AppText>
                <Button
                  label={a.shareAnalysis}
                  variant="ghost"
                  onPress={() => void Share.share({ message: entry.report })}
                />
              </View>
            ))}
            <Button
              label={a.clearHistory}
              variant="ghost"
              onPress={() =>
                confirmDestructive(a.clearHistory, a.chat.clearBody, () =>
                  forgetCarAnalysis(car.id),
                )
              }
            />
          </ExpandRow>
        ) : null}
      </RowList>

      <Greeting car={car} context={context} />
      {!checked ? (
        <Button
          label={copy.home.checkCar}
          variant="secondary"
          disabled={restricted}
          onPress={checkCar}
          testID="ai-check"
        />
      ) : null}

      {!chat.url ? (
        <Card>
          <AppText color={colors.textSecondary}>{a.notConfigured}</AppText>
        </Card>
      ) : restricted ? (
        <Card testID="ai-restricted">
          <AppText variant="bodyStrong">{a.stoppedOnly}</AppText>
        </Card>
      ) : (
        <>
          {!chat.token || (chat.typed && !chat.messages.length) ? (
            <Card>
              <AccessCodeField value={chat.typed} onChange={chat.setTyped} />
            </Card>
          ) : null}
          {chat.messages.length === 0 && chat.pending === null && !chat.failed ? (
            <Suggestions
              items={checked ? a.chat.starters : a.chat.generalStarters}
              onPick={ask}
              testID="ai-questions"
            />
          ) : null}
          <ChatThread chat={chat} onAsk={ask} />
        </>
      )}
    </Screen>
  );
}

/** Primeiro balão: o que o app já achou, calculado no celular, sem consultar a IA. */
function Greeting({ car, context }: { car: Car; context: VehicleContext }) {
  const { colors } = useTheme();
  if (context.checkedAt === null)
    return (
      <AiBubble testID="ai-greeting">
        <AppText>{a.chat.helloUnchecked(vehicleName(car))}</AppText>
      </AiBubble>
    );
  const analysis = analyzeLocally(context);
  return (
    <AiBubble testID="ai-greeting">
      <AppText variant="bodyStrong">
        {a.chat.hello(vehicleName(car), formatDateTime(context.checkedAt))}
      </AppText>
      <AppText>
        {context.severity ? copy.severity[context.severity].title : analysis.summary}
      </AppText>
      {analysis.findings.map((finding) => (
        <AppText key={finding}>• {finding}</AppText>
      ))}
      <AppText variant="caption" color={colors.textSecondary}>
        {a.chat.localNote}
      </AppText>
    </AiBubble>
  );
}

/** Tudo o que vai junto com a pergunta, com data e origem. */
function KnownData({ context }: { context: VehicleContext }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.known} testID="ai-known">
      {context.evidence.length === 0 ? (
        <AppText color={colors.textSecondary}>{a.noReading}</AppText>
      ) : null}
      {context.evidence.map((e) => (
        <View key={e.id}>
          <AppText variant="bodyStrong">{e.label}</AppText>
          <AppText color={colors.textSecondary}>{evidenceText(e)}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {evidenceDescription(e)}
          </AppText>
        </View>
      ))}
      {context.limitations.map((text) => (
        <AppText key={text} variant="caption" color={colors.textSecondary}>
          {text}
        </AppText>
      ))}
    </View>
  );
}

function evidenceDescription(e: VehicleContext['evidence'][number]): string {
  const statuses: Record<string, string> = {
    ...copy.queryStatus,
    OK: a.readingAvailable,
    REFERENCE: a.reference,
    STALE: copy.common.stale,
    NOT_REQUESTED: copy.common.notRequested,
  };
  const kinds: Record<string, string> = a.valueKind;
  return [
    a.sourceLabels[e.source],
    statuses[e.status] ?? copy.common.unavailable,
    e.kind && kinds[e.kind],
    e.at !== null && formatDateTime(e.at),
  ]
    .filter(Boolean)
    .join(' · ');
}

const useStyles = makeStyles(({ colors }) => ({
  saved: { gap: spacing.xs },
  known: { gap: spacing.sm },
  focus: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    minHeight: touch.minSize - 12,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    maxWidth: '100%',
  },
  focusText: { flexShrink: 1 },
}));
