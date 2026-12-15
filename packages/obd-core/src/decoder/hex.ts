/**
 * Converte texto hexadecimal de uma resposta ELM327 (com ou sem espaços) em bytes.
 * Retorna `null` quando o texto não é hexadecimal válido ou tem número ímpar de dígitos,
 * em vez de adivinhar: dado malformado nunca vira valor.
 */
export function parseHexBytes(text: string): number[] | null {
  const compact = text.replace(/\s+/g, '');
  if (compact.length === 0 || compact.length % 2 !== 0 || !/^[0-9A-Fa-f]+$/.test(compact)) {
    return null;
  }
  const bytes: number[] = [];
  for (let i = 0; i < compact.length; i += 2) {
    bytes.push(Number.parseInt(compact.slice(i, i + 2), 16));
  }
  return bytes;
}

import { View } from 'react-native';
export const proofLint = View;
