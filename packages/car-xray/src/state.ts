import type { PartId } from './parts';
import type { SystemId } from './systems';
import { DEFAULT_SHAPE, type VehicleShape } from './vehicle';

export type XrayView = 'car' | 'engine';
/** Lataria: inteira, quase invisível ou escondida. */
export type ShellLevel = 'full' | 'faint' | 'off';
export const SHELL_LEVELS: readonly ShellLevel[] = ['full', 'faint', 'off'];
export const QUALITIES = ['low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITIES)[number];

/**
 * O que a tela manda para a cena. `null` é "sem leitura": a cena nunca troca por zero
 * (motor em marcha ilustrativa, líquidos em cor neutra, tanque sem nível).
 */
export interface XrayState {
  rpm: number | null;
  coolantC: number | null;
  volts: number | null;
  fuelPct: number | null;
  throttlePct: number | null;
  /** Peças ligadas aos códigos encontrados: região a investigar, em amarelo. */
  faults: readonly PartId[];
  /** Peças com um aviso crítico confirmado pela central de alertas, em vermelho. */
  serious: readonly PartId[];
  /** Cilindros (1 a 4) com falha de combustão: ficam sem a queima. */
  misfire: readonly number[];
  /** Peça que a câmera mostra de perto. */
  focus: PartId | null;
  /** Só este sistema aparece. */
  system: SystemId | null;
  view: XrayView;
  exploded: boolean;
  shell: ShellLevel;
  sound: boolean;
  /** Tela coberta ou app em segundo plano: para de desenhar e economiza bateria. */
  paused: boolean;
  quality: Quality;
  /** Giro automático, pulsos e varredura. Desligado para quem prefere menos movimento. */
  effects: boolean;
  shape: VehicleShape;
  /** Muda de valor para a câmera voltar ao enquadramento da vista atual. */
  recenter: number;
}

export const EMPTY_XRAY_STATE: XrayState = {
  rpm: null,
  coolantC: null,
  volts: null,
  fuelPct: null,
  throttlePct: null,
  faults: [],
  serious: [],
  misfire: [],
  focus: null,
  system: null,
  view: 'car',
  exploded: false,
  shell: 'full',
  sound: false,
  paused: false,
  quality: 'medium',
  effects: true,
  shape: DEFAULT_SHAPE,
  recenter: 0,
};

/** Desempenho medido pela própria cena, no aparelho em que ela está rodando. */
export interface XrayStats {
  fps: number;
  loadMs: number;
  pixelRatio: number;
}

/** Mensagens da cena para o app. */
export type XrayEvent =
  | { type: 'ready' }
  | { type: 'part'; part: PartId | null }
  | ({ type: 'stats' } & XrayStats)
  | { type: 'error'; message: string };
