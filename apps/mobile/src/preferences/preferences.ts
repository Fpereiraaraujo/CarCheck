/**
 * Preferências simples do app, guardadas só no celular. Nada pessoal: só se as boas-vindas
 * já foram vistas, qual scanner foi usado por último (nome e id do aparelho Bluetooth) e o
 * modelo do carro (marca, modelo, ano, motor), sem placa, chassi ou VIN, e o rascunho do laudo
 * de compra (carro avaliado e respostas do comprador, também sem placa ou chassi) e as luzes do
 * painel que a pessoa marcou em cada verificação, e quando o app apagou os códigos do motor, as fotos da falha já lidas, os consertos que a pessoa acompanha, o catálogo de veículos
 * instalado, as vezes em que o app parou de falar com o carro (horário e motivo) e qual carro estava em uso em cada verificação,
 * e a credencial aleatória desta instalação no servidor RaioX Motor.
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
  | 'freeze.frames'
  | 'repairs'
  | 'battery.tests'
  | 'alerts'
  | 'alerts.settings'
  | 'monitor.asked'
  | 'catalog.pack'
  | 'checks.car'
  | 'autoconnect.settings'
  | 'drives'
  | 'drives.active'
  | 'drives.settings'
  | 'performance.runs'
  | 'widget.snapshot'
  | 'ai.history'
  | 'ai.access'
  | 'ai.device'
  | 'ai.chat'
  | 'push.installation'
  | 'push.registration'
  | 'xray.settings'
  | 'expanded.profiles'
  | 'expanded.modules'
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

/** O que o app usa do armazenamento chave-valor do expo-sqlite. */
export interface KeyValueStorage {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
  removeItemSync(key: string): unknown;
}

/**
 * Preferências sobre o armazenamento do celular, com uma cópia em memória. As telas consultam as
 * listas a cada desenho: sem a cópia, cada consulta relia o banco inteiro da chave.
 *
 * Se a leitura de uma chave falhar, "não consegui ler" não pode virar "está vazio": o próximo
 * registro gravaria uma lista de um item só por cima de tudo. A chave passa a valer só na memória
 * até o app reabrir, e o que está no celular fica intacto.
 */
export function storagePreferences(storage: KeyValueStorage): Preferences {
  const prefix = 'carcheck.';
  const known = new Map<PreferenceKey, string | null>();
  const unreadable = new Set<PreferenceKey>();
  const read = (key: PreferenceKey): string | null => {
    const cached = known.get(key);
    if (cached !== undefined) return cached;
    // Segunda tentativa: banco ocupado por um instante não é falha.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const value = storage.getItemSync(prefix + key);
        known.set(key, value);
        return value;
      } catch {
        // tenta de novo
      }
    }
    unreadable.add(key);
    known.set(key, null);
    return null;
  };
  const write = (key: PreferenceKey, value: string | null) => {
    read(key);
    known.set(key, value);
    if (unreadable.has(key)) return;
    try {
      if (value === null) storage.removeItemSync(prefix + key);
      else storage.setItemSync(prefix + key, value);
    } catch {
      // Sem armazenamento, a preferência vale só até fechar o app.
    }
  };
  return { get: read, set: write, remove: (key) => write(key, null) };
}

/** Armazenamento chave-valor do expo-sqlite. Null quando o módulo nativo não existe. */
export function createDevicePreferences(): Preferences | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- módulo nativo opcional
    const kv = require('expo-sqlite/kv-store') as KvModule;
    return storagePreferences(kv.Storage);
  } catch {
    return null;
  }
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
