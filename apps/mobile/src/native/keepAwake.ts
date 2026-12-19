import { useEffect } from 'react';

import { hasNativeModule } from './optionalModules';

/** Tela acesa enquanto `active` (HUD, medição de consumo). Build sem o módulo segue sem. */
export function useKeepAwake(tag: string, active = true): void {
  useEffect(() => {
    if (!active || !hasNativeModule('ExpoKeepAwake')) return undefined;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const keepAwake = require('expo-keep-awake') as typeof import('expo-keep-awake');
    keepAwake.activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => {
      keepAwake.deactivateKeepAwake(tag).catch(() => undefined);
    };
  }, [tag, active]);
}
