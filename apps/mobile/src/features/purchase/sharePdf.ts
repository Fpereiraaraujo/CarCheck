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
  /** Nome do arquivo que a outra pessoa recebe, sem a data e sem ".pdf". */
  fileName: string,
  /** Dia que vai no nome (hoje, se não disser). */
  at = Date.now(),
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
    const { uri } = await inTime(Print.printToFileAsync({ html, ...A4 }));
    await Sharing.shareAsync(await named(uri, `${fileName}-${fileDate(at)}`), {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle,
    });
    return 'PDF';
  } catch {
    return 'FAILED';
  }
}

/** "2026-12-24", para nome de arquivo (a barra não pode). */
function fileDate(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Sem limite, uma geração travada deixaria o botão em "Gerando…" para sempre. */
export const PRINT_TIMEOUT_MS = 30_000;

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('PRINT_TIMEOUT')), PRINT_TIMEOUT_MS);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** O expo-print dá um código como nome. Se não der para renomear, vale o arquivo como veio. */
async function named(uri: string, fileName: string): Promise<string> {
  if (!hasNativeModule('FileSystem')) return uri;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    const FS = require('expo-file-system') as typeof import('expo-file-system');
    const target = new FS.File(FS.Paths.cache, `${fileName}.pdf`);
    await new FS.File(uri).move(target, { overwrite: true });
    return target.uri;
  } catch {
    return uri;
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
