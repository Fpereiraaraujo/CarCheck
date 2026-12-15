import { Share } from 'react-native';

import { hasNativeModule } from '@/native/optionalModules';

/** Tamanho A4 em pontos (72 por polegada), que é o que o expo-print espera. */
const A4 = { width: 595, height: 842 };

export type ShareOutcome = 'PDF' | 'TEXT_FALLBACK' | 'FAILED';

/**
 * Gera o PDF e abre a folha de compartilhar do Android (WhatsApp, e-mail, Drive...).
 * Os módulos nativos são carregados só aqui: num build antigo, sem expo-print, o app não quebra
 * e compartilha o texto do laudo no lugar.
 */
export async function shareReportPdf(
  html: string,
  fallbackText: string,
  dialogTitle: string,
): Promise<ShareOutcome> {
  if (!hasNativeModule('ExpoPrint') || !hasNativeModule('ExpoSharing'))
    return shareText(fallbackText);
  let Print: typeof import('expo-print');
  let Sharing: typeof import('expo-sharing');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    Print = require('expo-print') as typeof import('expo-print');
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    Sharing = require('expo-sharing') as typeof import('expo-sharing');
  } catch {
    return shareText(fallbackText);
  }
  try {
    if (!(await Sharing.isAvailableAsync())) return shareText(fallbackText);
    const { uri } = await Print.printToFileAsync({ html, ...A4 });
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle,
    });
    return 'PDF';
  } catch {
    return 'FAILED';
  }
}

async function shareText(text: string): Promise<ShareOutcome> {
  try {
    await Share.share({ message: text });
    return 'TEXT_FALLBACK';
  } catch {
    return 'FAILED';
  }
}
