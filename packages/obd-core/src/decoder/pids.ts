import { parseHexBytes } from './hex';

/** Resposta positiva do modo 01 é 0x40 + 0x01. */
const MODE_01_RESPONSE = 0x41;

/**
 * Extrai os bytes de dados de uma resposta do modo 01 para o PID esperado.
 * Retorna `null` se a resposta não for do modo 01, for de outro PID ou tiver bytes a menos.
 */
function mode01Data(response: string, pid: number, length: number): number[] | null {
  const bytes = parseHexBytes(response);
  if (bytes === null || bytes.length !== 2 + length) return null;
  if (bytes[0] !== MODE_01_RESPONSE || bytes[1] !== pid) return null;
  return bytes.slice(2);
}

/**
 * PID 0x0C — rotação do motor. Fórmula SAE J1979: (256 × A + B) / 4, em rpm.
 */
export function decodeEngineRpm(response: string): number | null {
  const data = mode01Data(response, 0x0c, 2);
  if (data === null) return null;
  const [a, b] = data as [number, number];
  return (256 * a + b) / 4;
}

/**
 * PID 0x05 — temperatura do líquido de arrefecimento. Fórmula SAE J1979: A − 40, em °C.
 */
export function decodeCoolantTemperature(response: string): number | null {
  const data = mode01Data(response, 0x05, 1);
  if (data === null) return null;
  const [a] = data as [number];
  return a - 40;
}
