import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, TextInput, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, typography } from '@/design-system/tokens';

import type { Chat } from './useChat';

const a = copy.ai.intelligence;

/** Campo da pergunta com o botão de enviar, que vira "parar" enquanto a IA responde. */
export function ChatComposer({
  chat,
  value,
  onChange,
  onSend,
}: {
  chat: Chat;
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const busy = chat.pending !== null;
  const blocked = !busy && (!chat.token || !value.trim());
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <TextInput
          value={value}
          onChangeText={onChange}
          multiline
          maxLength={1000}
          placeholder={a.chat.placeholder}
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.accent}
          accessibilityLabel={a.question}
          testID="ai-question"
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={busy ? a.chat.stop : a.send}
          accessibilityState={{ disabled: blocked }}
          disabled={blocked}
          onPress={busy ? chat.stop : onSend}
          testID="ai-send"
          style={({ pressed }) => [styles.send, (pressed || blocked) && styles.dim]}
        >
          <Ionicons
            name={busy ? 'stop' : 'arrow-up'}
            size={24}
            color={colors.textOnPrimary}
            importantForAccessibility="no"
          />
        </Pressable>
      </View>
      {/* Consentimento sempre à vista até a primeira resposta; depois fica nos dados da conversa. */}
      {chat.messages.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {a.consent}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: touch.minSize,
    maxHeight: 132,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: typography.body.fontSize,
  },
  send: {
    width: touch.minSize,
    height: touch.minSize,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryPressed,
  },
  dim: { opacity: 0.5 },
}));
