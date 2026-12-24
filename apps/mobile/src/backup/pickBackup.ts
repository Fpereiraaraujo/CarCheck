import { hasNativeModule } from '@/native/optionalModules';

import { MAX_BACKUP_CHARS } from './backup';

export type PickOutcome =
  | { status: 'TEXT'; text: string }
  | { status: 'CANCELLED' }
  | { status: 'TOO_BIG' }
  | { status: 'FAILED' };

/** Abre o seletor de arquivos do Android e lê o arquivo escolhido. */
export async function pickBackupText(): Promise<PickOutcome> {
  if (!hasNativeModule('FileSystem')) return { status: 'FAILED' };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    const FS = require('expo-file-system') as typeof import('expo-file-system');
    // Qualquer tipo: alguns aplicativos de arquivos não reconhecem .json e o mostrariam apagado.
    const picked = await FS.File.pickFileAsync({ mimeTypes: '*/*' });
    if (picked.canceled) return { status: 'CANCELLED' };
    const file = picked.result;
    if (file.size !== null && file.size > MAX_BACKUP_CHARS) return { status: 'TOO_BIG' };
    return { status: 'TEXT', text: await file.text() };
  } catch {
    return { status: 'FAILED' };
  }
}
