/** Limites locais de memória para respostas offline. Não são parâmetros de uma rede veicular. */
export const MAX_RESPONSE_BYTES = 16_384;
export const MAX_RESPONSE_FRAMES = 64;

/**
 * Junta os pedaços que chegam do transporte até o prompt `>` do ELM327 e devolve o texto de
 * cada resposta completa. Os pedaços podem ter qualquer tamanho (até 1 byte); o resultado é
 * sempre o mesmo da resposta inteira (verificado por teste de propriedade).
 */
export class ResponseFramer {
  private buffer = '';

  /** Recebe um pedaço e devolve as respostas completas (sem o `>`), em ordem. */
  push(chunk: Uint8Array): string[] {
    const frames: string[] = [];
    for (const byte of chunk) {
      if (byte === 0) continue;
      if (byte === 0x3e) {
        if (frames.length >= MAX_RESPONSE_FRAMES) throw new Error('Limite de quadros excedido');
        frames.push(this.buffer);
        this.buffer = '';
      } else {
        if (this.buffer.length >= MAX_RESPONSE_BYTES)
          throw new Error('Limite de resposta excedido');
        this.buffer += String.fromCharCode(byte);
      }
    }
    return frames;
  }

  /** Descarta bytes incompletos (ex.: resto de uma resposta atrasada). */
  reset(): void {
    this.buffer = '';
  }

  get pending(): string {
    return this.buffer;
  }
}

const SEARCHING = /^SEARCHING\.\.\.$/i;
const BUS_INIT_OK = /^BUS INIT:\s*\.*\s*OK$/i;

/**
 * Limpa uma resposta: separa linhas (`\r`/`\n`), tira espaços nas pontas, remove linhas vazias,
 * o eco do comando enviado, `SEARCHING...` e `BUS INIT: ...OK`.
 */
export function cleanFrame(raw: string, sentCommand: string | null): string[] {
  const echo = sentCommand?.replace(/\s+/g, '').toUpperCase() ?? null;
  return raw
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .filter((line) => !(echo !== null && line.replace(/\s+/g, '').toUpperCase() === echo))
    .filter((line) => !SEARCHING.test(line) && !BUS_INIT_OK.test(line));
}
