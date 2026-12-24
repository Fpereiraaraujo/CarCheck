/** A maior resposta real (lista cheia de códigos, com cabeçalhos) fica bem abaixo disso. */
export const MAX_PENDING_CHARS = 4096;

/**
 * Junta os pedaços que chegam do transporte até o prompt `>` do ELM327 e devolve o texto de
 * cada resposta completa. Os pedaços podem ter qualquer tamanho (até 1 byte); o resultado é
 * sempre o mesmo da resposta inteira (verificado por teste de propriedade).
 */
export class ResponseFramer {
  private buffer = '';
  private tooLong = false;

  /** Recebe um pedaço e devolve as respostas completas (sem o `>`), em ordem. */
  push(chunk: Uint8Array): string[] {
    for (const byte of chunk) {
      // Alguns adaptadores mandam bytes nulos; não fazem parte da resposta.
      if (byte !== 0) this.buffer += String.fromCharCode(byte);
    }
    const frames: string[] = [];
    let index = this.buffer.indexOf('>');
    while (index !== -1) {
      frames.push(this.buffer.slice(0, index));
      this.buffer = this.buffer.slice(index + 1);
      index = this.buffer.indexOf('>');
    }
    if (this.buffer.length > MAX_PENDING_CHARS) {
      this.tooLong = true;
      this.buffer = '';
    }
    return frames;
  }

  /** O adaptador mandou texto demais sem terminar a resposta: não há mais sincronia (ADR 0026). */
  get overflowed(): boolean {
    return this.tooLong;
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
