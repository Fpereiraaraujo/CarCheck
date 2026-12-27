import { parseHexBytes } from './hex';

/** Família do protocolo, deduzida da descrição do ATDP ou do formato das linhas. */
export type ProtocolFamily = 'CAN11' | 'CAN29' | 'LEGACY';

/** Mensagem de uma central, já sem cabeçalho, PCI, preenchimento ou checksum. */
export interface EcuMessage {
  /** Endereço de quem respondeu (ex.: '7E8', '18DAF110', '10'); null sem cabeçalhos. */
  ecu: string | null;
  data: number[];
}

export type FrameParse =
  | {
      ok: true;
      messages: EcuMessage[];
      /**
       * Família efetivamente usada para separar os quadros: a do ATDP ou a deduzida pelos
       * cabeçalhos. null quando não há como saber (sem ATDP e sem cabeçalhos).
       */
      family: ProtocolFamily | null;
    }
  | { ok: false; reason: string };

/** ISO 15765-4 (CAN) aparece no ATDP como "ISO 15765-4 (CAN 11/500)" ou "(CAN 29/500)". */
export function familyFromDescription(description: string | null): ProtocolFamily | null {
  if (!description) return null;
  if (/15765|CAN/i.test(description)) return /29\//.test(description) ? 'CAN29' : 'CAN11';
  if (/9141|14230|J1850|KWP/i.test(description)) return 'LEGACY';
  return null;
}

function guessFamily(compact: string): ProtocolFamily {
  if (/^18DA/i.test(compact) && compact.length % 2 === 0) return 'CAN29';
  if (compact.length % 2 === 1) return 'CAN11';
  return 'LEGACY';
}

export interface ParseOptions {
  headers: boolean;
  family: ProtocolFamily | null;
  /**
   * Centrais que já mostraram completar os quadros até 8 bytes. Delas, um quadro mais curto é um
   * quadro que perdeu caracteres no caminho, mesmo que o tamanho pareça fechar.
   */
  padded?: ReadonlySet<string>;
}

/** Bytes de um quadro CAN clássico (PCI + dados), com ou sem preenchimento. */
const CAN_FRAME_BYTES = 8;

/**
 * Converte as linhas de dados de uma resposta em mensagens por central.
 * Com cabeçalhos ligados (ATH1), separa as respostas de cada central e remonta respostas
 * CAN de vários quadros (ISO-TP). Sem cabeçalhos, aceita o formato "0: / 1:" do ELM327.
 */
export function parseFrames(lines: string[], options: ParseOptions): FrameParse {
  const normalized = lines.map((l) => l.trim().toUpperCase());
  if (normalized.length === 0) return { ok: false, reason: 'vazio' };
  if (normalized.some((line) => /[\r\n]/.test(line)))
    return { ok: false, reason: 'linha quebrada' };
  return options.headers
    ? parseWithHeaders(normalized, options.family, options.padded)
    : parseWithoutHeaders(normalized, options.family);
}

function parseWithHeaders(
  lines: string[],
  family: ProtocolFamily | null,
  padded?: ReadonlySet<string>,
): FrameParse {
  const fam = family ?? guessFamily((lines[0] ?? '').replace(/[ \t]+/g, ''));
  if (fam === 'LEGACY') return parseLegacyWithHeaders(lines);
  // O identificador de 11 bits tem três dígitos. Em CAN29 são quatro bytes.
  const header = fam === 'CAN11' ? /^[0-9A-F]{3}/ : /^(?:[0-9A-F]{2}[ \t]*){4}/;

  interface Assembly {
    expected: number;
    data: number[];
    nextSeq: number;
  }
  const order: string[] = [];
  const singles: EcuMessage[] = [];
  const assemblies = new Map<string, Assembly>();

  // O ELM327 barato perde caracteres. O valor que sobra pode parecer válido (rotação 0D48 vira
  // 4800), então o tamanho do quadro precisa fechar: 8 bytes, ou exatamente o que o PCI anuncia.
  const sizeOk = (ecu: string, bytes: number[], needed: number) =>
    bytes.length === CAN_FRAME_BYTES || (bytes.length === needed && !padded?.has(ecu));

  for (const line of lines) {
    const prefix = header.exec(line)?.[0];
    if (!prefix) return { ok: false, reason: `linha curta: ${line}` };
    const ecu = prefix.replace(/[ \t]+/g, '');
    const bytes = parseHexBytes(line.slice(prefix.length));
    if (bytes === null) return { ok: false, reason: `hex: ${line}` };
    const pci = bytes[0] ?? 0;
    const type = pci >> 4;
    if (type === 0) {
      const length = pci & 0x0f;
      if (length === 0 || length > 7 || !sizeOk(ecu, bytes, 1 + length))
        return { ok: false, reason: `SF: ${line}` };
      singles.push({ ecu, data: bytes.slice(1, 1 + length) });
      if (!order.includes(ecu)) order.push(ecu);
    } else if (type === 1) {
      const expected = ((pci & 0x0f) << 8) | (bytes[1] ?? 0);
      if (bytes.length !== CAN_FRAME_BYTES || expected <= 7)
        return { ok: false, reason: `FF: ${line}` };
      assemblies.set(ecu, { expected, data: bytes.slice(2), nextSeq: 1 });
      if (!order.includes(ecu)) order.push(ecu);
    } else if (type === 2) {
      const assembly = assemblies.get(ecu);
      if (!assembly || (pci & 0x0f) !== assembly.nextSeq % 16) {
        return { ok: false, reason: `CF fora de ordem: ${line}` };
      }
      const missing = assembly.expected - assembly.data.length;
      if (missing <= 0 || !sizeOk(ecu, bytes, 1 + Math.min(missing, 7)))
        return { ok: false, reason: `CF: ${line}` };
      assembly.data.push(...bytes.slice(1));
      assembly.nextSeq++;
    } else {
      return { ok: false, reason: `PCI desconhecido: ${line}` };
    }
  }

  const messages: EcuMessage[] = [...singles];
  for (const [ecu, assembly] of assemblies) {
    if (assembly.data.length < assembly.expected) {
      return { ok: false, reason: `mensagem incompleta de ${ecu}` };
    }
    messages.push({ ecu, data: assembly.data.slice(0, assembly.expected) });
  }
  messages.sort((a, b) => order.indexOf(a.ecu ?? '') - order.indexOf(b.ecu ?? ''));
  return { ok: true, messages, family: fam };
}

/** ISO 9141 / KWP / J1850 com cabeçalhos: 3 bytes de cabeçalho + dados + checksum. */
function parseLegacyWithHeaders(lines: string[]): FrameParse {
  const messages: EcuMessage[] = [];
  for (const line of lines) {
    const bytes = parseHexBytes(line);
    if (bytes === null || bytes.length < 5) return { ok: false, reason: `legado: ${line}` };
    const body = bytes.slice(0, -1);
    const checksum = bytes[bytes.length - 1];
    const sum = body.reduce((acc, b) => (acc + b) & 0xff, 0);
    if (sum !== checksum) return { ok: false, reason: `checksum: ${line}` };
    const ecu = (bytes[2] ?? 0).toString(16).toUpperCase().padStart(2, '0');
    messages.push({ ecu, data: body.slice(3) });
  }
  return { ok: true, messages, family: 'LEGACY' };
}

/**
 * Sem cabeçalhos: cada linha é uma mensagem, exceto o formato multi-quadro do ELM327
 * ("00A" seguido de "0:...", "1:..."), que é remontado. Outra central pode responder junto numa
 * linha só.
 */
function parseWithoutHeaders(lines: string[], family: ProtocolFamily | null): FrameParse {
  const lengths = lines.filter((l) => /^[0-9A-F]{3}$/.test(l));
  const numbered = lines.filter((l) => /^[0-9A-F]:/.test(l));
  const singles = lines.filter((l) => !lengths.includes(l) && !numbered.includes(l));
  const messages: EcuMessage[] = [];
  if (lengths.length > 0 || numbered.length > 0) {
    // Duas respostas longas se misturam sem dizer de quem é cada linha: não adivinha.
    if (lengths.length !== 1) return { ok: false, reason: 'multi-quadro ambíguo' };
    const expected = Number.parseInt(lengths[0] ?? '', 16);
    const data: number[] = [];
    for (const [index, line] of numbered.entries()) {
      const bytes = parseHexBytes(line.slice(2));
      if (bytes === null) return { ok: false, reason: `hex: ${line}` };
      // "0:" traz 6 bytes e as demais 7 (a última pode vir só com o que falta), em ordem.
      const full = index === 0 ? 6 : 7;
      const missing = expected - data.length;
      if (
        Number.parseInt(line.slice(0, 1), 16) !== index % 16 ||
        missing <= 0 ||
        (bytes.length !== full && bytes.length !== Math.min(missing, full))
      )
        return { ok: false, reason: `multi-quadro: ${line}` };
      data.push(...bytes);
    }
    if (data.length < expected) return { ok: false, reason: 'multi-quadro incompleto' };
    messages.push({ ecu: null, data: data.slice(0, expected) });
  }
  for (const line of singles) {
    const bytes = parseHexBytes(line);
    if (bytes === null) return { ok: false, reason: `hex: ${line}` };
    messages.push({ ecu: null, data: bytes });
  }
  // O formato "0: / 1:" só existe em CAN (ISO-TP).
  return { ok: true, messages, family: family ?? (numbered.length > 0 ? 'CAN11' : null) };
}
