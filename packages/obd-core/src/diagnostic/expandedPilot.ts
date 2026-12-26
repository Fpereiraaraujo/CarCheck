import type { EcuMessage, ProtocolFamily } from '../decoder/frames';
import { PID_SPECS } from '../decoder/obd';
import {
  EXPANDED_PID_IDS,
  EXPANDED_PID_SPECS,
  validatedPidSupportMap,
  type ExpandedPidId,
} from './expandedCatalog';

/** Pré-requisitos apenas: quem autoriza o scanner real é a sessão (ADR 0104). */
export type ExpandedPilotStatus =
  | 'HEADERS_REQUIRED'
  | 'PROTOCOL_UNVERIFIED'
  | 'RESPONDER_UNVERIFIED'
  | 'SPEED_UNVERIFIED'
  | 'MAP_VERIFIED';
export interface ExpandedPilotReadiness {
  readonly status: ExpandedPilotStatus;
  readonly candidateIds: readonly ExpandedPidId[];
}
/** Efêmero, não persistido nem apresentado na UI. */
export interface ExpandedPilotEvidence {
  readonly ecu: string | null;
  readonly family: ProtocolFamily | null;
  readonly readiness: ExpandedPilotReadiness;
}
export interface PilotMap {
  readonly base: number;
  readonly messages: EcuMessage[];
}

/**
 * Usa exclusivamente os mapas já recebidos na conexão. A primeira homologação proposta é
 * conservadora: CAN com cabeçalhos, a central do motor respondendo uma vez a cada mapa, sequência de
 * mapas consistente e velocidade anunciada pela mesma central. Não infere suporte OEM.
 */
export function buildExpandedPilotEvidence(
  headers: boolean,
  family: ProtocolFamily | null,
  maps: readonly PilotMap[],
): ExpandedPilotEvidence {
  const blocked = (status: ExpandedPilotStatus): ExpandedPilotEvidence => ({
    ecu: null,
    family,
    readiness: Object.freeze({ status, candidateIds: Object.freeze([]) }),
  });
  if (!headers) return blocked('HEADERS_REQUIRED');
  if (family !== 'CAN11' && family !== 'CAN29') return blocked('PROTOCOL_UNVERIFIED');
  const expected = family === 'CAN11' ? '7E8' : '18DAF110';
  const pids = new Set<number>();
  if (!maps.length) return blocked('RESPONDER_UNVERIFIED');
  for (const [index, map] of maps.entries()) {
    if (
      map.base !== index * 32 ||
      index > 2 ||
      (index > 0 && !pids.has(map.base)) ||
      map.messages.some((m) => m.ecu === null)
    )
      return blocked('RESPONDER_UNVERIFIED');
    // Outra central (o câmbio automático, por exemplo) pode responder junto: só vale a do motor.
    const own = map.messages.filter((m) => m.ecu === expected);
    if (own.length !== 1) return blocked('RESPONDER_UNVERIFIED');
    const supported = validatedPidSupportMap(own, map.base);
    if (!supported) return blocked('RESPONDER_UNVERIFIED');
    for (const pid of supported) pids.add(pid);
  }
  if (!pids.has(PID_SPECS.VEHICLE_SPEED.pid)) return blocked('SPEED_UNVERIFIED');
  return {
    ecu: expected,
    family,
    readiness: Object.freeze({
      status: 'MAP_VERIFIED',
      candidateIds: Object.freeze(
        EXPANDED_PID_IDS.filter((id) => pids.has(EXPANDED_PID_SPECS[id].pid)),
      ),
    }),
  };
}

/** Exatamente uma resposta da central identificada; as de outras centrais identificadas não contam. */
export function matchingPilotReply(messages: EcuMessage[], ecu: string): EcuMessage | null {
  const own = messages.filter((o) => o.ecu === ecu);
  const m = own[0];
  return m &&
    own.length === 1 &&
    messages.every((o) => o.ecu !== null) &&
    m.data.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
    ? m
    : null;
}
