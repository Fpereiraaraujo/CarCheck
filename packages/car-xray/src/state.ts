import type { PartId } from './parts';

export type XrayView = 'car' | 'engine';

/**
 * O que a tela manda para a cena. `null` é "sem leitura": a cena nunca troca por zero
 * (motor em marcha ilustrativa, líquidos em cor neutra, tanque sem nível).
 */
export interface XrayState {
  rpm: number | null;
  coolantC: number | null;
  volts: number | null;
  fuelPct: number | null;
  /** Peças ligadas aos códigos encontrados. */
  faults: readonly PartId[];
  /** Cilindros (1 a 4) com falha de combustão: ficam sem a queima. */
  misfire: readonly number[];
  /** Peça que a câmera mostra de perto. */
  focus: PartId | null;
  view: XrayView;
  exploded: boolean;
  sound: boolean;
  /** Tela coberta ou app em segundo plano: para de desenhar e economiza bateria. */
  paused: boolean;
}

export const EMPTY_XRAY_STATE: XrayState = {
  rpm: null,
  coolantC: null,
  volts: null,
  fuelPct: null,
  faults: [],
  misfire: [],
  focus: null,
  view: 'car',
  exploded: false,
  sound: false,
  paused: false,
};

/** Mensagens da cena para o app. */
export type XrayEvent =
  { type: 'ready' } | { type: 'part'; part: PartId | null } | { type: 'error'; message: string };
