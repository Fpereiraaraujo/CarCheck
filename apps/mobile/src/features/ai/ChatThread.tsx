import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';
import { rateChatMessage, type ChatMessage } from '@/intelligence/chat';
import { reportAnswer, sendFeedback, type ReportReason } from '@/intelligence/client';

import type { Chat } from './useChat';

const a = copy.ai.intelligence;

/** Detalhes sempre na mesma ordem: o que se sabe, o que pode ser, o que falta e o que fazer. */
const SECTIONS = [
  'findings',
  'possibleCauses',
  'missingData',
  'recommendedChecks',
  'limitations',
] as const;

const REPORT_REASONS = ['OFFENSIVE', 'DANGEROUS', 'OTHER'] as const;

/** Pergunta da pessoa, à direita. */
function Question({ text }: { text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.question}>
      <AppText selectable>{text}</AppText>
    </View>
  );
}

/** Balão da IA, à esquerda. */
export function AiBubble({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.answer} testID={testID}>
      <View style={styles.author}>
        <Ionicons
          name="sparkles"
          size={14}
          color={colors.telemetry}
          importantForAccessibility="no"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.ai.title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

/** Perguntas prontas: tocar envia. */
export function Suggestions({
  items,
  onPick,
  disabled = false,
  testID,
}: {
  items: readonly string[];
  onPick: (question: string) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  if (!items.length) return null;
  return (
    <View style={styles.suggestions} testID={testID}>
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onPick(item)}
          style={({ pressed }) => [styles.suggestion, (pressed || disabled) && styles.dim]}
        >
          <AppText variant="caption" color={colors.accent} style={styles.suggestionText}>
            {item}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

function IconAction({
  icon,
  label,
  selected = false,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.icon, pressed && styles.dim]}
    >
      <Ionicons name={icon} size={18} color={selected ? colors.accent : colors.textSecondary} />
    </Pressable>
  );
}

function Answer({ message, chat }: { message: ChatMessage; chat: Chat }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [notice, setNotice] = useState('');
  const hasDetails =
    message.sources.length > 0 || SECTIONS.some((section) => message[section].length > 0);
  const rate = (helpful: boolean) => {
    if (!chat.url) return;
    setNotice('');
    sendFeedback(chat.url, message.id, helpful)
      .then(() => {
        rateChatMessage(message.vehicleId, message.id, helpful);
        setNotice(a.feedbackSaved);
      })
      .catch(() => setNotice(a.feedbackFailed));
  };
  const report = (reason: ReportReason) => {
    if (!chat.url) return;
    setReporting(false);
    setNotice('');
    reportAnswer(chat.url, message.id, reason, message.summary)
      .then(() => setNotice(a.report.sent))
      .catch(() => setNotice(a.report.failed));
  };
  return (
    <AiBubble testID={`ai-answer-${message.id}`}>
      <AppText selectable>{message.summary}</AppText>
      {hasDetails && open ? (
        <View style={styles.details}>
          {SECTIONS.map((section) =>
            message[section].length ? (
              <View key={section} style={styles.section}>
                <AppText variant="bodyStrong" accessibilityRole="header">
                  {a.sections[section]}
                </AppText>
                {message[section].map((item, i) => (
                  <AppText key={`${i}:${item}`}>• {item}</AppText>
                ))}
              </View>
            ) : null,
          )}
          {message.sources.length ? (
            <View style={styles.section}>
              <AppText variant="bodyStrong" accessibilityRole="header">
                {a.sources}
              </AppText>
              {message.sources.map((source) => (
                <AppText key={source.label} variant="caption" color={colors.textSecondary}>
                  {source.label}: {source.value}
                </AppText>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.actions}>
        {hasDetails ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
            style={styles.more}
            testID={`ai-details-${message.id}`}
          >
            <AppText variant="caption" color={colors.accent} style={styles.suggestionText}>
              {open ? a.chat.hideDetails : a.chat.showDetails}
            </AppText>
          </Pressable>
        ) : (
          <View style={styles.more} />
        )}
        <IconAction
          icon="share-social-outline"
          label={a.shareAnalysis}
          onPress={() => void Share.share({ message: messageReport(message) })}
        />
        <IconAction
          icon={message.helpful === true ? 'thumbs-up' : 'thumbs-up-outline'}
          label={a.chat.good}
          selected={message.helpful === true}
          onPress={() => rate(true)}
        />
        <IconAction
          icon={message.helpful === false ? 'thumbs-down' : 'thumbs-down-outline'}
          label={a.chat.bad}
          selected={message.helpful === false}
          onPress={() => rate(false)}
        />
        <IconAction
          icon={reporting ? 'flag' : 'flag-outline'}
          label={a.report.action}
          selected={reporting}
          onPress={() => setReporting(!reporting)}
          testID={`ai-report-${message.id}`}
        />
      </View>
      {reporting ? (
        <View style={styles.section}>
          <AppText variant="bodyStrong">{a.report.title}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {a.report.privacy}
          </AppText>
          <View style={styles.suggestions}>
            {REPORT_REASONS.map((reason) => (
              <Pressable
                key={reason}
                accessibilityRole="button"
                onPress={() => report(reason)}
                style={({ pressed }) => [styles.suggestion, pressed && styles.dim]}
              >
                <AppText variant="caption" color={colors.accent} style={styles.suggestionText}>
                  {a.report.reasons[reason]}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {notice ? (
        <AppText variant="caption" color={colors.textSecondary} accessibilityLiveRegion="polite">
          {notice}
        </AppText>
      ) : null}
    </AiBubble>
  );
}

const FAILURES = {
  LIMIT: a.quota,
  INVALID: a.chat.invalid,
  UNAVAILABLE: a.failure,
} as const;

/** Os balões da conversa, com a pergunta em andamento, a falha e as próximas perguntas. */
export function ChatThread({ chat, onAsk }: { chat: Chat; onAsk: (question: string) => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { messages, pending, failed } = chat;
  const last = messages.at(-1);
  return (
    <>
      {messages.map((message) => (
        <View key={message.id} style={styles.turn}>
          <Question text={message.question} />
          <Answer message={message} chat={chat} />
        </View>
      ))}
      {pending !== null ? (
        <View style={styles.turn}>
          <Question text={pending} />
          <AiBubble testID="ai-pending">
            <View style={styles.author} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={colors.telemetry} />
              <AppText color={colors.textSecondary}>{a.chat.thinking}</AppText>
            </View>
          </AiBubble>
        </View>
      ) : null}
      {failed && pending === null ? (
        <View style={styles.turn}>
          <Question text={failed.question} />
          <AiBubble testID="ai-failed">
            <AppText accessibilityLiveRegion="polite">{FAILURES[failed.reason]}</AppText>
            {failed.reason === 'UNAVAILABLE' ? (
              <Suggestions items={[a.chat.retry]} onPick={() => onAsk(failed.question)} />
            ) : null}
          </AiBubble>
        </View>
      ) : null}
      {last && pending === null && !failed ? (
        <Suggestions items={last.followUps} onPick={onAsk} testID="ai-follow-ups" />
      ) : null}
    </>
  );
}

export function messageReport(m: ChatMessage): string {
  return [
    `${copy.ai.title} · ${formatDateTime(m.at)}`,
    m.question,
    m.summary,
    ...SECTIONS.flatMap((section) =>
      m[section].length ? [a.sections[section], ...m[section].map((item) => `• ${item}`)] : [],
    ),
    ...(m.sources.length ? [a.sources, ...m.sources.map((s) => `• ${s.label}: ${s.value}`)] : []),
    a.scope,
  ].join('\n');
}

const useStyles = makeStyles(({ colors }) => ({
  turn: { gap: spacing.sm },
  question: {
    alignSelf: 'flex-end',
    maxWidth: '86%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderBottomRightRadius: 6,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.primarySoft,
  },
  answer: {
    alignSelf: 'flex-start',
    width: '94%',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  author: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  details: { gap: spacing.md },
  section: { gap: spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', marginBottom: -spacing.sm },
  more: { flex: 1, minHeight: touch.minSize, justifyContent: 'center' },
  icon: {
    minWidth: touch.minSize - 4,
    minHeight: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  suggestion: {
    minHeight: touch.minSize - 4,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  suggestionText: { fontWeight: '600' },
  dim: { opacity: 0.6 },
}));
