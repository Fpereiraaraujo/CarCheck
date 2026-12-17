import { Share } from 'react-native';

import { hasNativeModule } from '@/native/optionalModules';

export type ConversationShareOutcome = 'FILE' | 'TEXT_FALLBACK' | 'FAILED';

/**
 * Compartilha a gravação como arquivo .txt (cabe inteira no WhatsApp ou e-mail). Sem os
 * módulos nativos, compartilha como texto. expo-file-system já vem com o `expo` (sem build novo).
 */
export async function shareConversation(
  text: string,
  fileName: string,
  dialogTitle: string,
  mimeType = 'text/plain',
): Promise<ConversationShareOutcome> {
  if (!hasNativeModule('FileSystem') || !hasNativeModule('ExpoSharing')) return shareText(text);
  let FS: typeof import('expo-file-system');
  let Sharing: typeof import('expo-sharing');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    FS = require('expo-file-system') as typeof import('expo-file-system');
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    Sharing = require('expo-sharing') as typeof import('expo-sharing');
  } catch {
    return shareText(text);
  }
  try {
    if (!(await Sharing.isAvailableAsync())) return shareText(text);
    const file = new FS.File(FS.Paths.cache, fileName);
    file.create({ overwrite: true });
    await file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
    return 'FILE';
  } catch {
    return 'FAILED';
  }
}

async function shareText(text: string): Promise<ConversationShareOutcome> {
  try {
    await Share.share({ message: text });
    return 'TEXT_FALLBACK';
  } catch {
    return 'FAILED';
  }
}
