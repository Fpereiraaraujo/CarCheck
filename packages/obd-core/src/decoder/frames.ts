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

/**
 * Converte as linhas de dados de uma resposta em mensagens por central.
 * Com cabeçalhos ligados (ATH1), separa as respostas de cada central e remonta respostas
 * CAN de vários quadros (ISO-TP). Sem cabeçalhos, aceita o formato "0: / 1:" do ELM327.
 */
export function parseFrames(
  lines: string[],
  options: { headers: boolean; family: ProtocolFamily | null },
): FrameParse {
  const compactLines = lines.map((l) => l.replace(/\s+/g, '').toUpperCase());
  if (compactLines.length === 0) return { ok: false, reason: 'vazio' };
  return options.headers
    ? parseWithHeaders(compactLines, options.family)
    : parseWithoutHeaders(compactLines, options.family);
}

function parseWithHeaders(lines: string[], family: ProtocolFamily | null): FrameParse {
  const fam = family ?? guessFamily(lines[0] ?? '');
  if (fam === 'LEGACY') return parseLegacyWithHeaders(lines);
  const idLength = fam === 'CAN11' ? 3 : 8;

  interface Assembly {
    expected: number;
    data: number[];
    nextSeq: number;
  }
  const order: string[] = [];
  const singles: EcuMessage[] = [];
  const assemblies = new Map<string, Assembly>();

  for (const line of lines) {
    if (line.length <= idLength) return { ok: false, reason: `linha curta: ${line}` };
    const ecu = line.slice(0, idLength);
    const bytes = parseHexBytes(line.slice(idLength));
    if (!/^[0-9A-F]+$/.test(ecu) || bytes === null) return { ok: false, reason: `hex: ${line}` };
    if (bytes.length < 2 || bytes.length > 8)
      return { ok: false, reason: 'tamanho de quadro CAN inválido' };
    const pci = bytes[0] ?? 0;
    const type = pci >> 4;
    if (type === 0) {
      const length = pci & 0x0f;
      if (length === 0 || length > 7 || bytes.length < 1 + length || assemblies.has(ecu))
        return { ok: false, reason: `SF: ${line}` };
      singles.push({ ecu, data: bytes.slice(1, 1 + length) });
      if (!order.includes(ecu)) order.push(ecu);
    } else if (type === 1) {
      const expected = ((pci & 0x0f) << 8) | (bytes[1] ?? 0);
      if (expected <= 7 || bytes.length < 3 || assemblies.has(ecu))
        return { ok: false, reason: 'início multi-quadro inválido' };
      assemblies.set(ecu, { expected, data: bytes.slice(2), nextSeq: 1 });
      if (!order.includes(ecu)) order.push(ecu);
    } else if (type === 2) {
      const assembly = assemblies.get(ecu);
      if (
        !assembly ||
        assembly.data.length >= assembly.expected ||
        (pci & 0x0f) !== assembly.nextSeq % 16
      ) {
        return { ok: false, reason: `CF fora de ordem: ${line}` };
      }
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
 * ("00A" seguido de "0:...", "1:..."), que é remontado.
 */
function parseWithoutHeaders(lines: string[], family: ProtocolFamily | null): FrameParse {
  const first = lines[0] ?? '';
  if (/^[0-9A-F]{3}$/.test(first) && lines.slice(1).every((l) => /^[0-9A-F]:/.test(l))) {
    const expected = Number.parseInt(first, 16);
    const data: number[] = [];
    if (expected === 0) return { ok: false, reason: 'multi-quadro vazio' };
    for (const [index, line] of lines.slice(1).entries()) {
      if (Number.parseInt(line[0] ?? '', 16) !== index % 16 || data.length >= expected)
        return { ok: false, reason: 'sequência multi-quadro inválida' };
      const bytes = parseHexBytes(line.slice(2));
      if (bytes === null) return { ok: false, reason: `hex: ${line}` };
      data.push(...bytes);
    }
    if (data.length < expected) return { ok: false, reason: 'multi-quadro incompleto' };
    // O formato "0: / 1:" só existe em CAN (ISO-TP).
    return {
      ok: true,
      messages: [{ ecu: null, data: data.slice(0, expected) }],
      family: family ?? 'CAN11',
    };
  }
  const messages: EcuMessage[] = [];
  for (const line of lines) {
    const bytes = parseHexBytes(line);
    if (bytes === null) return { ok: false, reason: `hex: ${line}` };
    messages.push({ ecu: null, data: bytes });
  }
  return { ok: true, messages, family };
}
