import { systemOf, type PartId } from '@carcheck/car-xray';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, BulletList, Button, StatusPill } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

import { localAnswer, QUESTIONS, type QuestionId } from './answers';
import { Chip, ReadingGrid } from './controls';
import { LEVEL_TONE, type Finding } from './findings';
import {
  partReadings,
  STATE_TONE,
  type PartState,
  type XrayCode,
  type XrayReadings,
} from './model';

const x = copy.xray;

/** Tudo sobre uma peça: função, estado, códigos, dados, perguntas prontas e a CarCheck AI. */
export function PartPanel({
  part,
  state,
  codes,
  findings,
  fact,
  checkedAt,
  readings,
  source,
  onOpenFault,
  onOpenFinding,
  onTestBattery,
  onAskAi,
  onNext,
}: {
  part: PartId;
  /** Null no Explorar: ali não se fala do estado do carro. */
  state: PartState | null;
  codes: readonly XrayCode[];
  /** Outros achados do app nesta peça, do mais grave para o menos (ADR 0030). */
  findings: readonly Finding[];
  /** Último teste de bateria, bom ou ruim, nas peças que ele mede. */
  fact: string | null;
  checkedAt: number | null;
  readings: XrayReadings;
  source: 'check' | 'live' | 'simulated' | 'none';
  onOpenFault: ((code: string) => void) | null;
  onOpenFinding: (finding: Finding) => void;
  onTestBattery: (() => void) | null;
  onAskAi: (() => void) | null;
  onNext: (step: 1 | -1) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const [question, setQuestion] = useState<QuestionId | null>(null);
  const p = x.parts[part];
  const requests = source === 'none' ? [] : partReadings(part);
  // Na simulação não há consulta ao carro: a nota do estado falaria de algo que não houve.
  const note = state && source !== 'simulated' ? x.stateNotes[state] : null;
  return (
    <>
      <View style={styles.title}>
        <AppText
          variant="subtitle"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          testID="xray-part"
          style={styles.name}
        >
          {p.name}
        </AppText>
        {state ? (
          <View style={styles.state}>
            <StatusPill tone={STATE_TONE[state]} label={x.states[state]} testID="xray-part-state" />
          </View>
        ) : null}
      </View>
      {findings.map((f) => (
        <View key={f.topic} style={styles.block} testID={`xray-part-finding-${f.topic}`}>
          <AppText variant="bodyStrong" color={statusPalette[LEVEL_TONE[f.level]].foreground}>
            {f.title}
          </AppText>
          <AppText>{f.body}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {x.findings.line(f.evidence, formatDateTime(f.at))}
          </AppText>
          <Button
            label={f.action}
            variant="secondary"
            onPress={() => onOpenFinding(f)}
            testID={`xray-open-${f.topic}`}
          />
        </View>
      ))}
      <AppText>{p.role}</AppText>
      {fact ? (
        <AppText variant="caption" color={colors.textSecondary} testID="xray-battery-fact">
          {fact}
        </AppText>
      ) : null}
      {onTestBattery ? (
        <Button
          label={x.testBattery}
          icon="battery-half-outline"
          variant="secondary"
          onPress={onTestBattery}
          testID="xray-test-battery"
        />
      ) : null}
      {codes.map(({ code }) => (
        <View key={code} style={styles.block}>
          <AppText variant="bodyStrong" color={statusPalette.attention.foreground}>
            {x.codeLine(code, copy.fault.explain(code)?.title ?? null)}
          </AppText>
          {onOpenFault ? (
            <Button
              label={x.openFault(code)}
              variant="secondary"
              onPress={() => onOpenFault(code)}
              testID={`xray-open-${code}`}
            />
          ) : null}
        </View>
      ))}
      {note ? (
        <AppText variant="caption" color={colors.textSecondary} testID="xray-part-note">
          {note}
        </AppText>
      ) : null}
      {requests.length ? (
        <ReadingGrid
          requests={requests}
          readings={readings}
          note={(r) =>
            source === 'simulated'
              ? x.live.simulated
              : source === 'check'
                ? x.live.readAt(formatDateTime(r.at))
                : null
          }
        />
      ) : null}
      <AppText>
        <AppText variant="bodyStrong">{x.signs}: </AppText>
        {p.signs}
      </AppText>
      {source === 'none' ? (
        <AppText>
          <AppText variant="bodyStrong">{x.check}: </AppText>
          {x.checks[systemOf(part)]}
        </AppText>
      ) : null}
      {state && source !== 'simulated' ? (
        <View style={styles.block}>
          <AppText variant="bodyStrong" accessibilityRole="header">
            {x.ask.title}
          </AppText>
          <View style={styles.questions}>
            {QUESTIONS.map((q) => (
              <Chip
                key={q}
                label={x.ask.questions[q]}
                on={question === q}
                onPress={() => setQuestion(question === q ? null : q)}
                testID={`xray-ask-${q}`}
              />
            ))}
          </View>
          {question ? (
            <View accessibilityLiveRegion="polite" testID="xray-answer">
              <BulletList
                items={localAnswer(question, {
                  part,
                  state,
                  codes,
                  findings,
                  checkedAt,
                  readings,
                })}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {onAskAi ? (
        <Button
          label={x.ask.ai}
          icon="sparkles-outline"
          variant="secondary"
          onPress={onAskAi}
          testID="xray-ask-ai"
        />
      ) : null}
      <View style={styles.pair}>
        <View style={styles.half}>
          <Button
            label={x.previous}
            variant="ghost"
            onPress={() => onNext(-1)}
            testID="xray-previous"
          />
        </View>
        <View style={styles.half}>
          <Button label={x.next} variant="ghost" onPress={() => onNext(1)} testID="xray-next" />
        </View>
      </View>
    </>
  );
}

const useStyles = makeStyles(() => ({
  // A etiqueta se alinha ao topo; dentro da caixa, fica no meio da linha.
  state: { flexShrink: 1 },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  name: { flexShrink: 1 },
  block: { gap: spacing.sm },
  questions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
}));
