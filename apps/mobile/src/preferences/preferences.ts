/**
 * Preferências simples do app, guardadas só no celular. Nada pessoal: só se as boas-vindas
 * já foram vistas, qual scanner foi usado por último (nome e id do aparelho Bluetooth) e o
 * modelo do carro (marca, modelo, ano, motor), sem placa, chassi ou VIN, e o rascunho do laudo
 * de compra (carro avaliado e respostas do comprador, também sem placa ou chassi) e as luzes do
 * painel que a pessoa marcou em cada verificação, e quando o app apagou os códigos do motor, o catálogo de veículos
 * instalado, as vezes em que o app parou de falar com o carro (horário e motivo) e qual carro estava em uso em cada verificação.
 */
export interface Preferences {
  get(key: PreferenceKey): string | null;
  set(key: PreferenceKey, value: string): void;
  remove(key: PreferenceKey): void;
}

export type PreferenceKey =
  | 'onboarding.done'
  | 'scanner.last'
  | 'vehicle'
  | 'garage'
  | 'maintenance'
  | 'expenses'
  | 'documents'
  | 'reminders'
  | 'conversation.last'
  | 'appearance'
  | 'purchase.draft'
  | 'purchase.workspace'
  | 'dashboard.lights'
  | 'live.layout'
  | 'live.alerts'
  | 'trip.history'
  | 'live.recordings'
  | 'dtc.clears'
  | 'battery.tests'
  | 'alerts'
  | 'alerts.settings'
  | 'catalog.pack'
  | 'checks.car'
  | 'autoconnect.settings'
  | 'drives'
  | 'drives.active'
  | 'drives.settings'
  | 'performance.runs'
  | 'widget.snapshot'
  | 'ai.history'
  | 'push.installation'
  | 'push.registration'
  | 'xray.settings'
  | 'safety.log'
  | 'backup.undo';

export class MemoryPreferences implements Preferences {
  private readonly values = new Map<string, string>();

  constructor(initial: Partial<Record<PreferenceKey, string>> = {}) {
    for (const [k, v] of Object.entries(initial)) if (v !== undefined) this.values.set(k, v);
  }

  get(key: PreferenceKey): string | null {
    return this.values.get(key) ?? null;
  }

  set(key: PreferenceKey, value: string): void {
    this.values.set(key, value);
  }

  remove(key: PreferenceKey): void {
    this.values.delete(key);
  }
}

type KvModule = typeof import('expo-sqlite/kv-store');

/** Armazenamento chave-valor do expo-sqlite. Null quando o módulo nativo não existe. */
export function createDevicePreferences(): Preferences | null {
  let kv: KvModule | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    kv = require('expo-sqlite/kv-store') as KvModule;
  } catch {
    return null;
  }
  const storage = kv.Storage;
  const prefix = 'carcheck.';
  return {
    get: (key) => {
      try {
        return storage.getItemSync(prefix + key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        storage.setItemSync(prefix + key, value);
      } catch {
        // Sem armazenamento, a preferência vale só até fechar o app.
      }
    },
    remove: (key) => {
      try {
        storage.removeItemSync(prefix + key);
      } catch {
        // idem
      }
    },
  };
}

let shared: Preferences | null = null;

/** Instância única do app (o Jest pode trocar com `setPreferencesForTests`). */
export function preferences(): Preferences {
  shared ??= createDevicePreferences() ?? new MemoryPreferences();
  return shared;
}

export function setPreferencesForTests(p: Preferences): void {
  shared = p;
}
