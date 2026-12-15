import type { BleCharacteristic } from './types';

export interface SerialChannel {
  service: string;
  notify: string;
  write: string;
  withResponse: boolean;
}

/** Normaliza UUIDs: "fff1", "0000FFF1-0000-1000-8000-00805F9B34FB" → "fff1". */
export function shortUuid(uuid: string): string {
  const u = uuid.toLowerCase();
  const m = /^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/.exec(u);
  return m ? m[1]! : u;
}

/**
 * Perfis conhecidos de adaptadores ELM327 BLE (serviço, notificação, escrita). A ordem
 * importa: o primeiro que existir no aparelho é usado. Aparelhos fora desta lista caem na
 * busca genérica abaixo.
 */
const KNOWN_PROFILES: readonly { service: string; notify: string; write: string }[] = [
  { service: 'fff0', notify: 'fff1', write: 'fff2' }, // clones "OBDII"/"V-LINK" comuns
  { service: 'ffe0', notify: 'ffe1', write: 'ffe1' }, // módulos HM-10 e parecidos
  { service: '18f0', notify: '2af0', write: '2af1' }, // Vgate iCar Pro / vLinker
];

/** Serviços padrão do GATT que nunca são o canal serial. */
const STANDARD_SERVICES = new Set(['1800', '1801', '180a', '180f']);

const canNotify = (c: BleCharacteristic) =>
  c.properties.includes('Notify') || c.properties.includes('Indicate');
const canWrite = (c: BleCharacteristic) =>
  c.properties.includes('Write') || c.properties.includes('WriteWithoutResponse');

function channel(
  service: string,
  notify: BleCharacteristic,
  write: BleCharacteristic,
): SerialChannel {
  return {
    service,
    notify: notify.characteristic,
    write: write.characteristic,
    // Escrita com resposta é mais lenta, mas não perde bytes; só usa sem resposta se for a única.
    withResponse: write.properties.includes('Write'),
  };
}

/**
 * Escolhe o par notificação/escrita que funciona como porta serial do ELM327.
 * Primeiro os perfis conhecidos; depois qualquer serviço não padrão com os dois papéis.
 */
export function pickSerialChannel(chars: readonly BleCharacteristic[]): SerialChannel | null {
  const find = (service: string, uuid: string) =>
    chars.find((c) => shortUuid(c.service) === service && shortUuid(c.characteristic) === uuid);

  for (const p of KNOWN_PROFILES) {
    const notify = find(p.service, p.notify);
    const write = find(p.service, p.write);
    if (notify && write && canNotify(notify) && canWrite(write)) {
      return channel(notify.service, notify, write);
    }
  }

  const byService = new Map<string, BleCharacteristic[]>();
  for (const c of chars) {
    if (STANDARD_SERVICES.has(shortUuid(c.service))) continue;
    byService.set(c.service, [...(byService.get(c.service) ?? []), c]);
  }
  for (const [service, list] of byService) {
    const notify = list.find(canNotify);
    const write = list.find(canWrite);
    if (notify && write) return channel(service, notify, write);
  }
  return null;
}

const OBD_NAME = /obd|elm|v-?link|vgate|icar|veepeak|konnwei|obdlink|scan|car/i;

/** Nomes que costumam ser de scanner aparecem primeiro na lista. */
export function isLikelyObdName(name: string): boolean {
  return OBD_NAME.test(name);
}
