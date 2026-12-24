import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { notificationPermission, type PermissionState } from './nativeNotifications';

/**
 * Permissão de notificação, conferida de novo sempre que o app volta para a frente: a pessoa
 * pode ter mudado nas configurações do Android. Null enquanto não respondeu.
 */
export function useNotificationPermission(): [PermissionState | null, () => void] {
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const check = useCallback(() => void notificationPermission().then(setPermission), []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [check]);
  return [permission, check];
}

/** Ligado no app, mas o Android não deixa passar: nenhum aviso chegaria. */
export function isBlocked(permission: PermissionState | null): boolean {
  return permission === 'DENIED' || permission === 'UNDETERMINED';
}
