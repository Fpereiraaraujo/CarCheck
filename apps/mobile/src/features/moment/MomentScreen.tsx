import { DEFAULT_SHAPE, hasPart, partsForDtc, type XrayState } from '@carcheck/car-xray';
import type { DiagnosticResult } from '@carcheck/obd-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, EmptyState, Screen } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import type { ClearedFreezeFrame } from '@/dtcClear/clearLog';
import { frameOf, recordFreeze, useFreezes } from '@/history/freezeLog';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useMoving } from '@/obd/useMoving';
import { useTripState } from '@/trip/tripRecorder';
import { useGarage } from '@/vehicle/vehicle';

import { FreezeFrameValues, freezeRows } from '../shared/FreezeFrameValues';
import { useGoBack } from '../shared/navigation';
import { buildScene, faultsFrom, isPurchase } from '../xray/model';
import { useXraySettings } from '../xray/settings';
import { useScreenActive } from '../xray/useScreenActive';
import { canDraw3d, XrayStage } from '../xray/XrayStage';
import { momentSentence, momentSteps, type MomentStepId } from './moment';

const m = copy.moment;
/** Tempo de cada cena, com folga para a câmera chegar e a pessoa ler. */
export const STEP_MS = 3_200;

const VIEW: Record<MomentStepId, Pick<XrayState, 'view' | 'shell'>> = {
  speed: { view: 'car', shell: 'full' },
  engine: { view: 'engine', shell: 'faint' },
  temperature: { view: 'engine', shell: 'faint' },
  fault: { view: 'car', shell: 'faint' },
};

/** As cenas da foto da falha no carro em 3D, uma por vez, com os valores que a central guardou. */
function MomentScene({ frame, carId }: { frame: ClearedFreezeFrame; carId: string | null }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const settings = useXraySettings();
  const active = useScreenActive();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const [sound, setSound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  const shape = (carId ? settings.shapes[carId] : undefined) ?? DEFAULT_SHAPE;
  const part = partsForDtc(frame.dtc).find((p) => hasPart(shape, p)) ?? null;
  const steps = momentSteps(frame.dtc, frame.values, part ? copy.xray.parts[part].name : null);
  const last = steps.length - 1;
  const step = steps[index] ?? steps[last]!;
  const flat = settings.flat || failed || !canDraw3d();
  // Com o 3D, a primeira cena só conta depois que o desenho aparece.
  const running = playing && active && (flat || ready);
  useEffect(() => {
    if (!running) return undefined;
    const t = setTimeout(() => {
      if (index < last) setIndex(index + 1);
      else setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [running, index, last]);

  const { ENGINE_RPM: rpm, COOLANT_TEMP: coolant, THROTTLE_POS: throttle } = frame.values;
  const onFault = step.id === 'fault';
  // As peças só acendem na última cena: antes, a foto ainda está contando a situação.
  const scene: XrayState = {
    ...buildScene(
      faultsFrom(onFault ? [{ code: frame.dtc, states: ['STORED'] }] : [], shape),
      {},
      {
        shape,
        quality: settings.quality,
        effects: settings.effects,
        focus: onFault ? part : null,
        ...VIEW[step.id],
        paused: !active,
        sound: sound && !!rpm,
      },
    ),
    rpm: rpm ?? null,
    coolantC: coolant ?? null,
    throttlePct: throttle ?? null,
  };
  const go = (next: number) => {
    setPlaying(false);
    setIndex(next);
  };

  return (
    <View style={styles.player} testID="moment-player">
      {flat ? null : (
        // Sem toque: a página rola por cima do desenho. Girar é no Raio-X.
        <View style={styles.stage} pointerEvents="none">
          <XrayStage
            state={scene}
            onPart={() => undefined}
            onStats={() => undefined}
            onReady={() => setReady(true)}
            onFail={() => setFailed(true)}
          />
        </View>
      )}
      <View style={styles.caption} accessibilityLiveRegion="polite" testID={`moment-${step.id}`}>
        <AppText variant="display">{step.title}</AppText>
        <AppText color={colors.textSecondary}>{step.detail}</AppText>
      </View>
      <View style={styles.dots}>
        {steps.map((s, i) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={m.goTo(i + 1, steps.length, s.title)}
            accessibilityState={{ selected: i === index }}
            onPress={() => go(i)}
            hitSlop={{ top: 18, bottom: 18 }}
            style={[styles.dot, { backgroundColor: i <= index ? colors.accent : colors.border }]}
            testID={`moment-dot-${i}`}
          />
        ))}
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            label={playing ? m.pause : index === last ? m.again : m.play}
            icon={playing ? 'pause' : index === last ? 'refresh' : 'play'}
            variant="secondary"
            onPress={() => {
              if (!playing && index === last) setIndex(0);
              setPlaying(!playing);
            }}
            testID="moment-play"
          />
        </View>
        {!flat && rpm ? (
          <View style={styles.action}>
            <Button
              label={sound ? m.soundOff : m.soundOn}
              icon={sound ? 'volume-high-outline' : 'volume-mute-outline'}
              variant="secondary"
              onPress={() => setSound((v) => !v)}
              testID="moment-sound"
            />
          </View>
        ) : null}
      </View>
      {flat ? null : (
        <AppText variant="caption" color={colors.textSecondary}>
          {rpm ? m.motion : copy.xray.motionIllustrative}
        </AppText>
      )}
    </View>
  );
}

/** Texto para mandar ao mecânico, com origem e só com o que a central guardou. */
export function momentShareText(result: DiagnosticResult, frame: ClearedFreezeFrame): string {
  const title = copy.fault.explain(frame.dtc)?.title;
  return [
    m.shareTitle(title ? `${frame.dtc} (${title})` : frame.dtc),
    ...(result.origin === 'REAL' ? [] : [copy.share.simulated]),
    m.readAt(formatDateTime(result.finishedAt)),
    '',
    momentSentence(frame.values) ?? m.noSentence,
    ...freezeRows(frame.values).map((r) => `- ${r.label}: ${r.text}`),
    '',
    m.caveat,
  ].join('\n');
}

export function MomentScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const { verificacao } = useLocalSearchParams<{ verificacao?: string }>();
  const { state, service } = useObd();
  const { entries } = useHistory();
  const freezes = useFreezes();
  const garage = useGarage();
  const driving = useMoving();
  const trip = useTripState();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const last = state.lastResult;
  const result =
    verificacao === undefined || last?.id === verificacao
      ? last
      : (entries.find((e) => e.id === verificacao)?.result ?? null);
  const frame = result ? frameOf(result, freezes) : null;
  const moving = driving || trip.status === 'RUNNING';
  const connected = state.connection.step === 'READY';
  // A foto é da central de agora: só entra na verificação desta conexão, do carro da pessoa.
  const readable =
    result !== null && last?.id === result.id && !state.purchaseInspection && !isPurchase(result);

  const read = async () => {
    if (!result) return;
    setBusy(true);
    setNotice(null);
    const out = await service.readFreezeFrame().catch(() => null);
    const t = copy.centralTests;
    if (out?.status === 'DONE') setNotice(recordFreeze(result, out) ? null : m.otherCode(out.dtc));
    else if (out === null) setNotice(t.busy);
    else if (out.status === 'NONE') setNotice(t.freeze.none);
    else if (out.status === 'UNSUPPORTED') setNotice(t.freeze.unsupported);
    else setNotice(out.status === 'CANCELLED' ? t.cancelled : t.connectionLost);
    setBusy(false);
  };

  let content;
  if (!result) {
    content = <EmptyState icon="camera-outline" title={m.noCheck} body={m.intro} />;
  } else if (moving) {
    content = <EmptyState icon="car-outline" title={m.movingTitle} body={m.movingBody} />;
  } else if (frame) {
    const sentence = momentSentence(frame.values);
    content = (
      <>
        <MomentScene
          key={`${result.id}:${frame.dtc}`}
          frame={frame}
          carId={result.context?.vehicleId ?? garage.activeId}
        />
        <Card testID="moment-summary">
          <AppText variant="subtitle" accessibilityRole="header">
            {m.summaryTitle}
          </AppText>
          <AppText>{sentence ?? m.noSentence}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {m.caveat}
          </AppText>
          <Button
            label={m.share}
            icon="share-social-outline"
            onPress={() => void Share.share({ message: momentShareText(result, frame) })}
            testID="moment-share"
          />
        </Card>
        <Card>
          <FreezeFrameValues dtc={frame.dtc} values={frame.values} />
        </Card>
        {partsForDtc(frame.dtc).length ? (
          <Button
            label={m.openXray}
            icon="cube-outline"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/raio-x',
                params: { codigo: frame.dtc, verificacao: result.id },
              })
            }
          />
        ) : null}
      </>
    );
  } else {
    content = (
      <EmptyState icon="camera-outline" title={m.unreadTitle} body={readable ? m.intro : m.tooLate}>
        {notice ? <AppText accessibilityRole="alert">{notice}</AppText> : null}
        {!readable || !connected ? (
          <Button
            label={connected ? copy.xray.checkCar : copy.live.connect}
            onPress={() => router.push('/conexao')}
            testID="moment-connect"
          />
        ) : (
          <Button
            label={busy ? copy.centralTests.reading : m.read}
            disabled={busy}
            onPress={() => void read()}
            testID="moment-read"
          />
        )}
      </EmptyState>
    );
  }

  return (
    <Screen
      title={m.title}
      origin={result?.origin ?? state.origin}
      onBack={goBack}
      testID="moment-screen"
    >
      {content}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  player: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  stage: {
    height: 290,
    borderRadius: radius.md,
    overflow: 'hidden',
    // O fundo do desenho 3D é sempre o marinho da marca.
    backgroundColor: '#0E1235',
  },
  caption: { gap: 2, minHeight: 72 },
  dots: { flexDirection: 'row', gap: spacing.sm },
  dot: { flex: 1, height: 5, borderRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: '45%' },
}));
