import type { ConnectionErrorCode } from '@carcheck/obd-core';
import { Linking } from 'react-native';

import type { ObdService } from '@/obd/ObdService';

/** O que o botão principal de cada erro de conexão faz. */
export function connectionErrorAction(
  code: ConnectionErrorCode,
  service: ObdService,
  goHome: () => void,
): () => void {
  switch (code) {
    case 'BLUETOOTH_OFF':
    case 'PERMISSION_DENIED':
      return () => {
        void Linking.openSettings();
      };
    case 'CANCELLED':
    case 'ADAPTER_NOT_VALIDATED':
    case 'VEHICLE_NOT_STATIONARY':
    case 'TRANSPORT_UNAVAILABLE':
      return () => {
        service.disconnect();
        goHome();
      };
    default:
      return () => service.startScan();
  }
}
