import type { Vehicle } from './vehicle';

const ELECTRIC =
  /\b(?:hibrid[oa]?|hybrid|m?hev|phev|reev|ev|dm-?i|e-?hybrid|e-?power|e-?tron|recharge|prius|eletric[oa]?|electric)\b/i;
const START_STOP = /\bstart\s*[-/&]?\s*stop\b/i;

/**
 * O cadastro diz que o carro é híbrido, elétrico ou tem Start-Stop. Nesses, rotação 0 não prova
 * que ele está desligado: pode estar pronto para andar (ADR 0026). Só o que está escrito no
 * cadastro; ausência aqui não garante o contrário, e as conferências do núcleo continuam valendo.
 */
export function canMoveWithEngineOff(car: Vehicle | null): boolean {
  if (!car) return false;
  // Acento quebra o \b do JavaScript: compara sem acentos.
  const text = [car.model, car.version ?? '', car.engine]
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return ELECTRIC.test(text) || START_STOP.test(text);
}
