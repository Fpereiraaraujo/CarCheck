import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { AccessCodeField } from '@/features/shared/AccessCodeField';
import { fitContext } from '@/intelligence/chatContext';
import type { VehicleContext } from '@/intelligence/context';

import { ChatComposer } from './ChatComposer';
import { ChatThread } from './ChatThread';
import { useChat } from './useChat';

/** A conversa dentro de outra tela (carro avaliado na pré-compra). */
export function Conversation({
  vehicleId,
  context,
  focus,
}: {
  vehicleId: string;
  context: VehicleContext;
  focus: string | undefined;
}) {
  const { colors } = useTheme();
  const chat = useChat(vehicleId, fitContext(context), focus);
  const [text, setText] = useState(
    focus === 'purchase' && chat.messages.length === 0 ? copy.purchase.aiQuestion : '',
  );
  if (!chat.url)
    return <AppText color={colors.textSecondary}>{copy.ai.intelligence.notConfigured}</AppText>;
  return (
    <View style={{ gap: spacing.md }}>
      <AccessCodeField value={chat.typed} onChange={chat.setTyped} />
      <ChatThread chat={chat} onAsk={chat.send} />
      <ChatComposer
        chat={chat}
        value={text}
        onChange={setText}
        onSend={() => {
          if (chat.send(text)) setText('');
        }}
      />
    </View>
  );
}
