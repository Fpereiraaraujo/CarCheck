/**
 * Converte texto hexadecimal de uma resposta ELM327 (com ou sem espaços) em bytes.
 * Retorna `null` quando o texto não é hexadecimal válido ou tem número ímpar de dígitos,
 * em vez de adivinhar: dado malformado nunca vira valor.
 */
export function parseHexBytes(text: string): number[] | null {
  // Aceita um único quadro, com separadores apenas entre bytes completos.
  const frame = text.trim();
  if (!/^(?:[0-9A-Fa-f]{2}[ \t]*)+$/.test(frame)) return null;
  const compact = frame.replace(/[ \t]+/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < compact.length; i += 2) {
    bytes.push(Number.parseInt(compact.slice(i, i + 2), 16));
  }
  return bytes;
}
