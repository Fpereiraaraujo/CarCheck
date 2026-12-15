import { requireOptionalNativeModule } from 'expo';

/**
 * O módulo nativo existe neste build? Conferir antes do `require`: num build antigo, o
 * `require` de um pacote Expo sem o nativo mostra a tela de erro em vez de cair no `catch`.
 */
export function hasNativeModule(name: string): boolean {
  try {
    return requireOptionalNativeModule(name) !== null;
  } catch {
    return false;
  }
}
